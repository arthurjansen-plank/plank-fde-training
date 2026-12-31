import { mkdir } from "node:fs/promises";

import { config, type Database } from "@/lib/config";
import { SCHEMA } from "@/lib/schema";

// The only module that talks to the database. Everything else calls query().
// config.database picks the driver (see src/lib/config.ts):
// - postgres.js for a postgres:// server;
// - PGlite, Postgres compiled to WebAssembly, for memory:// and .data/pg.
// Both speak the same SQL, so tests on PGlite cover the real queries.
//
// Every query runs as APP_ROLE with app.tenant set to the deployment's
// customer, so row-level security (src/lib/schema.ts) limits it to that
// customer's rows. Only the schema runs as the connecting user, the owner.

const APP_ROLE = "workbot_app";

export type Row = Record<string, unknown>;

export type Connection = {
  query(text: string, params: unknown[]): Promise<Row[]>;
  // Runs SQL text that may hold several statements, without params, as the
  // owner. For the schema only.
  exec(text: string): Promise<void>;
  // The schema this connection has applied (or is applying), and when it is done.
  schema: string;
  ready: Promise<void>;
};

// Applies the schema to a connection whose schema is another one: at the
// first connect, and in dev when a merged migration changes SCHEMA under a
// running server (hot reload brings the new code, not a new connection).
// Concurrent queries wait on one run. A failed run is forgotten, to retry,
// even one whose exec throws before it returns a promise.
function applySchema(db: Connection): Promise<void> {
  if (db.schema !== SCHEMA) {
    db.schema = SCHEMA;
    db.ready = (async () => db.exec(SCHEMA))().catch((error: unknown) => {
      db.schema = "";
      throw error;
    });
  }
  return db.ready;
}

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
    const db: Connection = {
      // unsafe() only means "raw SQL text": values still travel as $1, $2.
      // A batch is one implicit transaction: the role and tenant last as long
      // as it does, on one server connection behind a pooler, and it adds no
      // round trip. Text values carry their type (25), so set_config needs no
      // describe round trip.
      query: async (text, params) => {
        const [, rows] = await sql.batch([
          sql.unsafe(
            "SELECT set_config('role', $1, true), set_config('app.tenant', $2, true)",
            [sql.typed(APP_ROLE, 25), sql.typed(config.customer, 25)],
          ),
          sql.unsafe(text, params as never[]),
        ]);
        return rows as unknown as Row[];
      },
      exec: async (text) => {
        await sql.begin(async (tx) => {
          await tx.unsafe("SELECT set_config('app.tenant', $1, true)", [
            config.customer,
          ]);
          await tx.unsafe(text);
        });
      },
      schema: "",
      ready: Promise.resolve(),
    };
    await applySchema(db);
    return db;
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
  const db: Connection = {
    query: async (text, params) => (await pglite.query<Row>(text, params)).rows,
    // One connection, so the role stays set between queries: step up to apply
    // the schema, then down again. A first run that fails leaves no role to
    // step down to, and its connection is thrown away.
    exec: async (text) => {
      await pglite.exec("RESET ROLE");
      await pglite.query("SELECT set_config('app.tenant', $1, false)", [
        config.customer,
      ]);
      await pglite.exec(text);
      await pglite.exec(`SET ROLE ${APP_ROLE}`);
    },
    schema: "",
    ready: Promise.resolve(),
  };
  await applySchema(db);
  return db;
}

// One connection per server process, kept on globalThis because Next.js
// bundles each route on its own (its type is in src/types/globals.d.ts).
// A failed connection is forgotten, so the next query tries again.
async function connection(): Promise<Connection> {
  globalThis.workbotDb ??= connect(config.database).catch((error: unknown) => {
    globalThis.workbotDb = undefined;
    throw error;
  });
  const db = await globalThis.workbotDb;
  await applySchema(db);
  return db;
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
