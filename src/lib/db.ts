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
    const sql = postgres(database.url, { max: 5, onnotice: () => {} });
    await sql.unsafe(SCHEMA);
    return {
      // unsafe() only means "raw SQL text": values still travel as $1, $2.
      query: async (text, params) =>
        (await sql.unsafe(text, params as never[])) as unknown as Row[],
    };
  }

  const { PGlite } = await import("@electric-sql/pglite");
  if (database.dataDir !== "memory://") {
    await mkdir(database.dataDir, { recursive: true });
  }
  const pglite = await PGlite.create(database.dataDir);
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
