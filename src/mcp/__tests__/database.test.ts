import { createServer, type AddressInfo } from "node:net";

import { PGlite } from "@electric-sql/pglite";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { query } from "@/lib/db";
import { createRequest, listRequests } from "@/lib/requests";

import {
  asSubquery,
  databaseServer,
  readOnlyQuery,
  ROW_LIMIT,
} from "../database";

// The server and an SDK Client talk over a linked pair of in-memory
// transports: the same MCP messages Claude Code sends, without a process.
// The database is the app's in-memory Postgres (vitest.config.mts).

const client = new Client({ name: "test", version: "1.0.0" });

beforeAll(async () => {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await databaseServer(query).connect(serverSide);
  await client.connect(clientSide);
});

afterAll(async () => {
  await client.close();
});

type ToolAnswer = { isError?: boolean; text: string };

async function call(
  name: string,
  args: Record<string, unknown> = {},
): Promise<ToolAnswer> {
  const result = await client.callTool({ name, arguments: args });
  const [first] = result.content as { type: string; text: string }[];
  return { isError: result.isError === true, text: first.text };
}

async function callJson(name: string, args: Record<string, unknown> = {}) {
  const answer = await call(name, args);
  expect(answer.isError, answer.text).toBe(false);
  return JSON.parse(answer.text);
}

describe("database MCP server", () => {
  beforeAll(async () => {
    await createRequest({ title: "Order laptops", team: "finance" });
  });

  it("lists its three tools and the tables resource", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      "describe-table",
      "query",
      "schema",
    ]);
    const { resources } = await client.listResources();
    expect(resources.map((r) => r.uri)).toEqual(["db://tables"]);
  });

  describe("query", () => {
    it("answers a SELECT with its rows", async () => {
      const answer = await callJson("query", {
        sql: "SELECT team, count(*)::int AS requests FROM requests GROUP BY team;",
      });
      expect(answer).toEqual({
        rowCount: 1,
        truncated: false,
        rows: [{ team: "finance", requests: 1 }],
      });
    });

    it(`stops at ${ROW_LIMIT} rows and says the answer was cut`, async () => {
      const answer = await callJson("query", {
        sql: "SELECT n FROM generate_series(1, 500) AS n",
      });
      expect(answer.rowCount).toBe(ROW_LIMIT);
      expect(answer.truncated).toBe(true);
      expect(answer.rows).toHaveLength(ROW_LIMIT);
    });

    it.each([
      // A complete row, so only the read-only guard can refuse it.
      [
        "an INSERT",
        `INSERT INTO requests (id, title, team, priority, status, created_at)
         VALUES (gen_random_uuid(), 'x', 'finance', 'low', 'open', now())`,
      ],
      ["a DELETE", "DELETE FROM requests"],
      ["a DROP", "DROP TABLE requests"],
      ["two statements", "SELECT 1; DELETE FROM requests"],
      [
        "a DELETE inside WITH",
        "WITH gone AS (DELETE FROM requests RETURNING id) SELECT * FROM gone",
      ],
      ["a subquery escape", "SELECT 1) AS a; DELETE FROM requests; SELECT (1"],
    ])("refuses %s and changes nothing", async (_name, sql) => {
      const answer = await call("query", { sql });
      expect(answer.isError).toBe(true);
      expect(await listRequests()).toHaveLength(1);
    });

    it("answers a bad query with Postgres's message", async () => {
      const answer = await call("query", { sql: "SELECT nope FROM requests" });
      expect(answer.isError).toBe(true);
      expect(answer.text).toMatch(/nope/);
    });
  });

  it("schema lists each table with its columns and constraints", async () => {
    const { tables } = await callJson("schema");
    expect(tables.map((t: { name: string }) => t.name)).toEqual([
      "chunks",
      "contacts",
      "credentials",
      "documents",
      "filings",
      "inbox",
      "keys",
      "locations",
      "memories",
      "notes",
      "notifications",
      "prompts",
      "recordings",
      "reports",
      "requests",
      "sessions",
      "syncs",
      "ticket_events",
      "tickets",
      "traces",
      "users",
      "vendors",
    ]);
    const requests = tables.find(
      (t: { name: string }) => t.name === "requests",
    );
    expect(requests.columns).toContainEqual({
      name: "id",
      type: "uuid",
      nullable: false,
      default: null,
    });
    expect(requests.constraints).toContainEqual({
      name: "requests_pkey",
      definition: "PRIMARY KEY (id)",
    });
  });

  describe("describe-table", () => {
    it("shows the columns, the row count and sample rows", async () => {
      const answer = await callJson("describe-table", { table: "requests" });
      expect(answer.table).toBe("requests");
      expect(answer.rowCount).toBe(1);
      expect(answer.columns.map((c: { name: string }) => c.name)).toContain(
        "title",
      );
      expect(answer.sample).toHaveLength(1);
      expect(answer.sample[0].title).toBe("Order laptops");
    });

    it("refuses a table that doesn't exist, even one carrying SQL", async () => {
      for (const table of ["missing", 'requests"; DROP TABLE requests; --']) {
        const answer = await call("describe-table", { table });
        expect(answer.isError).toBe(true);
        expect(answer.text).toMatch(/No table named/);
      }
      expect(await listRequests()).toHaveLength(1);
    });
  });

  it("db://tables lists the tables", async () => {
    const { contents } = await client.readResource({ uri: "db://tables" });
    const [first] = contents;
    // A resource holds text or binary (blob); this one is text.
    expect(first.mimeType).toBe("application/json");
    expect("text" in first && JSON.parse(first.text)).toEqual({
      tables: [
        "chunks",
        "contacts",
        "credentials",
        "documents",
        "filings",
        "inbox",
        "keys",
        "locations",
        "memories",
        "notes",
        "notifications",
        "prompts",
        "recordings",
        "reports",
        "requests",
        "sessions",
        "syncs",
        "ticket_events",
        "tickets",
        "traces",
        "users",
        "vendors",
      ],
    });
  });
});

describe("readOnlyQuery", () => {
  // Records each unsafe call, and fails the statement when told to.
  function fakeSql(failure?: Error) {
    const unsafe = vi.fn(async (text: string) => {
      if (failure && text === "SELECT 1") throw failure;
      return [{ n: 1 }];
    });
    const release = vi.fn();
    return { unsafe, release, reserve: async () => ({ unsafe, release }) };
  }

  it("runs the statement alone, in a rolled-back read-only transaction", async () => {
    const sql = fakeSql();
    expect(await readOnlyQuery(sql)("SELECT 1")).toEqual([{ n: 1 }]);
    expect(sql.unsafe.mock.calls).toEqual([
      ["BEGIN READ ONLY"],
      ["SELECT 1", [], { simple: false }],
      ["ROLLBACK"],
    ]);
    expect(sql.release).toHaveBeenCalledOnce();
  });

  it("rolls back, releases and passes the error on when the statement fails", async () => {
    const failure = new Error("syntax error");
    const sql = fakeSql(failure);
    await expect(readOnlyQuery(sql)("SELECT 1")).rejects.toBe(failure);
    expect(sql.unsafe.mock.calls.at(-1)).toEqual(["ROLLBACK"]);
    expect(sql.release).toHaveBeenCalledOnce();
  });
});

// PGlite behind a TCP port, so the real postgres.js client talks to a real
// Postgres in its wire protocol, which decides how many statements may run.
async function serve(database: PGlite) {
  // AuthenticationOk, then ReadyForQuery.
  const welcome = Buffer.from([82, 0, 0, 0, 8, 0, 0, 0, 0, 90, 0, 0, 0, 5, 73]);
  const server = createServer((socket) => {
    let buffer = Buffer.alloc(0);
    let started = false;
    let queue = Promise.resolve();
    socket.on("data", (data) => {
      buffer = Buffer.concat([buffer, data]);
      // The startup message has no type byte; every later one does.
      for (;;) {
        const head = started ? 1 : 0;
        if (buffer.length < head + 4) return;
        const length = head + buffer.readInt32BE(head);
        if (buffer.length < length) return;
        const message = new Uint8Array(buffer.subarray(0, length));
        buffer = buffer.subarray(length);
        if (!started) {
          started = true;
          socket.write(welcome);
        } else if (message[0] === "X".charCodeAt(0)) {
          socket.end();
        } else {
          queue = queue.then(async () => {
            socket.write(await database.execProtocolRaw(message));
          });
        }
      }
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return server;
}

describe("the query tool over postgres.js", () => {
  const client = new Client({ name: "test", version: "1.0.0" });
  let database: PGlite;
  let server: Awaited<ReturnType<typeof serve>>;
  let sql: postgres.Sql;

  beforeAll(async () => {
    database = await PGlite.create();
    await database.exec(
      "CREATE TABLE requests (id int); INSERT INTO requests VALUES (1)",
    );
    server = await serve(database);
    const { port } = server.address() as AddressInfo;
    sql = postgres({
      host: "127.0.0.1",
      port,
      max: 1,
      ssl: false,
      fetch_types: false,
    });
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    await databaseServer(readOnlyQuery(sql)).connect(serverSide);
    await client.connect(clientSide);
  });

  afterAll(async () => {
    await client.close();
    await sql.end();
    server.close();
    await database.close();
  });

  it("refuses a payload that would leave the transaction and write", async () => {
    const count = async () =>
      (await database.query("SELECT count(*)::int AS n FROM requests")).rows;
    const before = await count();
    const answer = await client.callTool({
      name: "query",
      arguments: {
        sql: "SELECT 1) a; COMMIT; BEGIN READ WRITE; DELETE FROM requests; COMMIT; SELECT * FROM (SELECT 1",
      },
    });
    expect(answer.isError).toBe(true);
    expect(await count()).toEqual(before);
  });
});

describe("asSubquery", () => {
  it("drops a trailing semicolon and keeps a trailing comment closed", () => {
    expect(asSubquery("  SELECT 1; ")).toBe(
      `SELECT * FROM (\nSELECT 1\n) AS result LIMIT ${ROW_LIMIT + 1}`,
    );
    expect(asSubquery("SELECT 1 -- note")).toContain("-- note\n)");
  });

  it("drops repeated semicolons and one before a comment", () => {
    expect(asSubquery("SELECT 1;;")).toContain("\nSELECT 1\n)");
    expect(asSubquery("SELECT 1; ; \n")).toContain("\nSELECT 1\n)");
    const commented = asSubquery("SELECT 1; -- end");
    expect(commented).not.toContain(";");
    expect(commented).toContain("\nSELECT 1\n-- end\n)");
    expect(asSubquery("SELECT 1; -- it's done")).not.toContain(";");
  });

  it("drops a semicolon before a block comment", () => {
    expect(asSubquery("SELECT 1; /* end */")).toContain(
      "\nSELECT 1\n/* end */\n)",
    );
    expect(asSubquery("SELECT 1; /* a; */ ; -- b")).toContain(
      "\nSELECT 1\n/* a; */\n-- b\n)",
    );
  });

  it.each([
    "SELECT 1 /* done; */",
    "SELECT ';--'",
    "SELECT 'a\n; -- b'",
    "SELECT E'it\\'s; -- b'",
    'SELECT 1 AS ";--"',
    "SELECT $$;--$$",
    "SELECT 1 -- done;",
  ])("leaves a semicolon that isn't a terminator: %j", (sql) => {
    expect(asSubquery(sql)).toContain(`\n${sql}\n)`);
  });
});
