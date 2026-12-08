// Serves the read-only database MCP server (src/mcp/database.ts) on stdio,
// for Claude Code. .mcp.json starts it with:
//
//   npx tsx --env-file-if-exists=.env.local mcp/database.ts
//
// stdout carries the MCP messages, so this file writes only to stderr.
//
// It needs a Postgres server (DATABASE_URL=postgres://...). The embedded
// database in .data/pg can be open in only one process, the dev server's,
// and a second process could corrupt it, so that one is refused.

import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import postgres from "postgres";

import { config } from "@/lib/config";
import type { Row } from "@/lib/db";
import { databaseServer, type Query } from "@/mcp/database";

if (config.database.driver !== "postgres") {
  console.error(
    "The database MCP server needs a Postgres server: set DATABASE_URL to a postgres:// URL in .env.local.",
  );
  process.exit(1);
}

// One connection, opened on the first query, that defaults to read-only
// transactions and stops any statement after 10 seconds.
const sql = postgres(config.database.url, {
  max: 1,
  connect_timeout: 5,
  onnotice: () => {},
  connection: {
    application_name: "workbot-mcp-database",
    default_transaction_read_only: true,
    statement_timeout: 10_000,
  },
});

// Every statement runs in a READ ONLY transaction that is always rolled
// back, so even a statement that got past the query tool's subquery can't
// change anything. reserve() keeps BEGIN, the statement and ROLLBACK on one
// connection.
const readOnlyQuery: Query = async (text, params = []) => {
  const connection = await sql.reserve();
  try {
    await connection.unsafe("BEGIN READ ONLY");
    return (await connection.unsafe(
      text,
      params as never[],
    )) as unknown as Row[];
  } finally {
    await connection.unsafe("ROLLBACK").catch(() => {});
    connection.release();
  }
};

// tsx runs this file as CommonJS (package.json has no "type": "module"),
// which has no top-level await, hence main().
async function main() {
  await databaseServer(readOnlyQuery).connect(new StdioServerTransport());
  console.error("WorkBot database MCP server ready (read-only).");

  // Claude Code closes stdin when it stops the server.
  process.stdin.on("close", () => {
    void sql.end({ timeout: 2 }).finally(() => process.exit(0));
  });
}

main().catch((error: unknown) => {
  console.error("The database MCP server failed to start:", error);
  process.exit(1);
});
