import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import type { Row } from "@/lib/db";

// An MCP server that lets Claude Code read WorkBot's database and never
// change it. It takes the function that runs SQL, so tests pass the app's
// in-memory database and mcp/database.ts passes a read-only connection.
//
// Reads only, in two layers:
// 1. Here: the query tool runs the SQL as a subquery,
//    `SELECT * FROM (<sql>) AS result LIMIT 101`. Postgres refuses a second
//    statement or an INSERT, UPDATE or DELETE there, and stops at 101 rows.
// 2. readOnlyQuery: every statement runs alone, in a READ ONLY transaction
//    that is rolled back. mcp/database.ts gives it a connection whose
//    transactions default to read only.

export type Query = (text: string, params?: unknown[]) => Promise<Row[]>;

// The part of a postgres.js client that readOnlyQuery uses.
type ReservableSql = {
  reserve(): Promise<{
    unsafe(
      text: string,
      params?: never[],
      options?: { simple: boolean },
    ): PromiseLike<unknown>;
    release(): void;
  }>;
};

// Every statement runs in a READ ONLY transaction that is always rolled
// back, so even a statement that got past the query tool's subquery can't
// change anything. `simple: false` makes Postgres refuse several statements:
// without params, postgres.js would otherwise run them all, and one could
// COMMIT its way out of the transaction. reserve() keeps BEGIN, the statement
// and ROLLBACK on one connection.
export function readOnlyQuery(sql: ReservableSql): Query {
  return async (text, params = []) => {
    const connection = await sql.reserve();
    try {
      await connection.unsafe("BEGIN READ ONLY");
      return (await connection.unsafe(text, params as never[], {
        simple: false,
      })) as Row[];
    } finally {
      await connection.unsafe("ROLLBACK").then(undefined, () => {});
      connection.release();
    }
  };
}

// The most rows the query tool returns. It asks for one more, to know
// whether the answer was cut.
export const ROW_LIMIT = 100;

// How many rows describe-table shows as a sample.
export const SAMPLE_ROWS = 5;

// Only the app's own tables: Postgres keeps its catalogs in other schemas.
const SCHEMA_NAME = "public";

// The pieces of SQL that may hold a ";" that ends nothing (strings, quoted
// names, comments), then ";", spaces and any other character.
const SQL_TOKEN =
  /\b[eE]'(?:\\[\s\S]|''|[^'\\])*'|'(?:[^']|'')*'|"(?:[^"]|"")*"|(\$(?:[A-Za-z_]\w*)?\$)[\s\S]*?\1|\/\*[\s\S]*?\*\/|--[^\n]*|;|\s+|[\s\S]/g;

// Drops the semicolons that end the statement, keeping any comment after
// them on a line of its own.
function withoutSemicolons(sql: string): string {
  const tokens: string[] = sql.match(SQL_TOKEN) ?? [];
  let end = tokens.length;
  while (end > 0 && /^(;$|\s|--|\/\*)/.test(tokens[end - 1])) end--;
  const tail = tokens.slice(end);
  if (!tail.includes(";")) return sql;
  const comments = tail.filter((token) => /^(--|\/\*)/.test(token));
  return [tokens.slice(0, end).join(""), ...comments].join("\n");
}

// Trailing semicolons are fine to type, but would break the subquery.
// The SQL goes on its own lines, so a trailing -- comment stays closed.
export function asSubquery(sql: string): string {
  const statement = withoutSemicolons(sql.trim());
  return `SELECT * FROM (\n${statement}\n) AS result LIMIT ${ROW_LIMIT + 1}`;
}

// A name Postgres reads as exactly this identifier: "requests" -> "requests".
const quoteIdentifier = (name: string) => `"${name.replaceAll('"', '""')}"`;

// Tool answers are text. Counts arrive as bigint from some drivers, which
// JSON.stringify can't write, so they become strings.
// A column or constraint row without its "table" field, once it's listed
// under its table.
function withoutTable(row: Row): Row {
  const copy = { ...row };
  delete copy.table;
  return copy;
}

function json(value: unknown) {
  const text = JSON.stringify(
    value,
    (_key, v: unknown) => (typeof v === "bigint" ? v.toString() : v),
    2,
  );
  return { content: [{ type: "text" as const, text }] };
}

// A failed query answers with Postgres's message, so Claude can fix the SQL.
function failure(error: unknown) {
  const text = error instanceof Error ? error.message : String(error);
  return { content: [{ type: "text" as const, text }], isError: true };
}

async function tableNames(query: Query): Promise<string[]> {
  const rows = await query(
    `SELECT table_name AS name FROM information_schema.tables
     WHERE table_schema = $1 AND table_type = 'BASE TABLE'
     ORDER BY table_name`,
    [SCHEMA_NAME],
  );
  return rows.map((row) => String(row.name));
}

async function columns(query: Query, table?: string): Promise<Row[]> {
  return query(
    `SELECT table_name AS "table", column_name AS name, data_type AS type,
            is_nullable = 'YES' AS nullable, column_default AS "default"
     FROM information_schema.columns
     WHERE table_schema = $1 AND ($2::text IS NULL OR table_name = $2)
     ORDER BY table_name, ordinal_position`,
    [SCHEMA_NAME, table ?? null],
  );
}

async function constraints(query: Query): Promise<Row[]> {
  return query(
    `SELECT rel.relname AS "table", con.conname AS name,
            pg_get_constraintdef(con.oid) AS definition
     FROM pg_constraint con
     JOIN pg_class rel ON rel.oid = con.conrelid
     JOIN pg_namespace ns ON ns.oid = rel.relnamespace
     WHERE ns.nspname = $1
     ORDER BY rel.relname, con.conname`,
    [SCHEMA_NAME],
  );
}

export function databaseServer(query: Query): McpServer {
  const server = new McpServer({ name: "workbot-database", version: "1.0.0" });

  server.registerTool(
    "query",
    {
      title: "Run a read-only query",
      description: `Runs one read-only SQL statement (SELECT, WITH or VALUES) on WorkBot's Postgres database and returns up to ${ROW_LIMIT} rows as JSON. Writes, DDL and several statements are refused. Use the schema tool first to see the tables and columns.`,
      inputSchema: {
        sql: z.string().min(1).describe("One SELECT statement"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ sql }) => {
      try {
        const rows = await query(asSubquery(sql));
        const truncated = rows.length > ROW_LIMIT;
        return json({
          rowCount: Math.min(rows.length, ROW_LIMIT),
          truncated,
          rows: rows.slice(0, ROW_LIMIT),
        });
      } catch (error) {
        return failure(error);
      }
    },
  );

  server.registerTool(
    "schema",
    {
      title: "Show the database schema",
      description:
        "Lists every table in WorkBot's database, with its columns (name, type, nullable, default) and its constraints (primary keys, checks, foreign keys).",
      annotations: { readOnlyHint: true },
    },
    async () => {
      try {
        const [allColumns, allConstraints] = await Promise.all([
          columns(query),
          constraints(query),
        ]);
        const tables = (await tableNames(query)).map((name) => ({
          name,
          columns: allColumns.filter((c) => c.table === name).map(withoutTable),
          constraints: allConstraints
            .filter((c) => c.table === name)
            .map(withoutTable),
        }));
        return json({ tables });
      } catch (error) {
        return failure(error);
      }
    },
  );

  server.registerTool(
    "describe-table",
    {
      title: "Describe one table",
      description: `Shows one table's columns, how many rows it has, and ${SAMPLE_ROWS} sample rows.`,
      inputSchema: {
        table: z.string().min(1).describe("A table name, such as requests"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ table }) => {
      try {
        // Only a name that exists reaches the SQL text below, so it can't
        // carry SQL of its own.
        if (!(await tableNames(query)).includes(table)) {
          return failure(new Error(`No table named "${table}".`));
        }
        const name = `${quoteIdentifier(SCHEMA_NAME)}.${quoteIdentifier(table)}`;
        const [tableColumns, [count], sample] = await Promise.all([
          columns(query, table),
          query(`SELECT count(*) AS rows FROM ${name}`),
          query(`SELECT * FROM ${name} LIMIT ${SAMPLE_ROWS}`),
        ]);
        return json({
          table,
          rowCount: Number(count?.rows ?? 0),
          columns: tableColumns.map(withoutTable),
          sample,
        });
      } catch (error) {
        return failure(error);
      }
    },
  );

  server.registerResource(
    "tables",
    "db://tables",
    {
      title: "Tables",
      description: "The tables in WorkBot's database.",
      mimeType: "application/json",
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "application/json",
          text: JSON.stringify({ tables: await tableNames(query) }),
        },
      ],
    }),
  );

  return server;
}
