import { mkdir } from "node:fs/promises";

import { config, type Database } from "@/lib/config";
import { SCHEMA } from "@/lib/schema";

// The only module that talks to the database. Everything else calls query().
// config.database picks the driver (see src/lib/config.ts):
// - postgres.js for a postgres:// server;
// - PGlite, Postgres compiled to WebAssembly, for memory:// and .data/pg.
// Both speak the same SQL, so tests on PGlite cover the real queries.

export type Row = Record<string, unknown>;

type Connection = {
  query(text: string, params: unknown[]): Promise<Row[]>;
};

async function connect(database: Database): Promise<Connection> {
  if (database.driver === "postgres") {
    const { default: postgres } = await import("postgres");
    // onnotice: silence "already exists, skipping" from the schema.
    // connect_timeout: give up on an unreachable server after 5 seconds.
    const sql = postgres(database.url, {
      max: 5,
      connect_timeout: 5,
      onnotice: () => {},
    });
    await sql.unsafe(SCHEMA);
    return {
      // unsafe() only means "raw SQL text": values still travel as $1, $2.
      query: async (text, params) =>
        (await sql.unsafe(text, params as never[])) as unknown as Row[],
    };
  }

  const { PGlite } = await import("@electric-sql/pglite");
  // pgvector, for the knowledge base's embeddings (the chunks table).
  const { vector } = await import("@electric-sql/pglite-pgvector");
  if (database.dataDir !== "memory://") {
    await mkdir(database.dataDir, { recursive: true });
  }
  const pglite = await PGlite.create(database.dataDir, {
    extensions: { vector },
  });
  await pglite.exec(SCHEMA);
  return {
    query: async (text, params) => (await pglite.query<Row>(text, params)).rows,
  };
}

// One connection per server process, kept on globalThis because Next.js
// bundles each route on its own (its type is in src/types/globals.d.ts).
// A failed connection is forgotten, so the next query tries again.
function connection(): Promise<Connection> {
  globalThis.workbotDb ??= connect(config.database).catch((error: unknown) => {
    globalThis.workbotDb = undefined;
    throw error;
  });
  return globalThis.workbotDb;
}

// Runs one SQL statement and returns its rows. Pass values as params
// ($1, $2, ...), never inside the text.
export async function query(text: string, params: unknown[] = []) {
  return (await connection()).query(text, params);
}

// How long checkDatabase waits for an answer before calling it down.
export const CHECK_TIMEOUT_MS = 5000;

// True when the database answers `select 1` within the timeout. Never throws:
// a refused connection, a failed query and a hang all give false.
export async function checkDatabase(
  timeoutMs = CHECK_TIMEOUT_MS,
): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), timeoutMs);
  });
  const ping = query("select 1 as ok").then(
    // Number(): some drivers return integers as text ("1").
    (rows) => Number(rows[0]?.ok) === 1,
    (error: unknown) => {
      // The reason goes to the server logs only, never to the caller.
      console.error("Database check failed:", error);
      return false;
    },
  );
  try {
    return await Promise.race([ping, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
