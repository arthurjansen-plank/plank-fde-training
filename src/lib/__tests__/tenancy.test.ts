import { randomUUID } from "node:crypto";

import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { config } from "@/lib/config";
import { query } from "@/lib/db";
import { SCHEMA } from "@/lib/schema";

// One database, 2 customers: the owner applies the schema, then steps down to
// workbot_app, and app.tenant says whose rows that role sees.

let db: PGlite;

const tenant = (name: string) =>
  db.query("SELECT set_config('app.tenant', $1, false)", [name]);

const addNote = (text: string, owner?: string) =>
  db.query(
    owner
      ? "INSERT INTO notes (id, text, created_at, tenant) VALUES ($1, $2, now(), $3)"
      : "INSERT INTO notes (id, text, created_at) VALUES ($1, $2, now())",
    owner ? [randomUUID(), text, owner] : [randomUUID(), text],
  );

const notes = async () =>
  (await db.query("SELECT text FROM notes ORDER BY seq")).rows;

beforeAll(async () => {
  db = await PGlite.create("memory://", { extensions: { vector } });
  await db.exec(SCHEMA);
  await db.exec("SET ROLE workbot_app");
  await tenant("a");
  await addNote("from a");
});

afterAll(async () => {
  await db.close();
});

describe("row-level security", () => {
  it("lets each tenant read only its own rows", async () => {
    await tenant("b");
    expect(await notes()).toEqual([]);
    await addNote("from b");
    expect(await notes()).toEqual([{ text: "from b" }]);
    await tenant("a");
    expect(await notes()).toEqual([{ text: "from a" }]);
  });

  it("refuses a write that names the other tenant", async () => {
    await tenant("b");
    await expect(addNote("sneaky", "a")).rejects.toThrow(/row-level security/);
    await tenant("a");
    await expect(db.query("UPDATE notes SET tenant = 'b'")).rejects.toThrow(
      /row-level security/,
    );
  });

  it("gives a connection with no tenant nothing to read or write", async () => {
    // Empty is what a pooled connection holds after a transaction's setting.
    await tenant("");
    expect(await notes()).toEqual([]);
    await expect(addNote("nobody's")).rejects.toThrow();
    await expect(addNote("nobody's", "")).rejects.toThrow(/row-level security/);
    await db.exec("RESET app.tenant");
    expect(await notes()).toEqual([]);
    await expect(addNote("nobody's")).rejects.toThrow();
  });
});

describe("the schema", () => {
  const asOwner = async <T>(run: () => Promise<T>) => {
    await db.exec("RESET ROLE");
    try {
      return await run();
    } finally {
      await db.exec("SET ROLE workbot_app");
    }
  };

  it("gives workbot_app no table and no way around the policies", async () => {
    const { rows } = await db.query(
      `SELECT rolsuper, rolbypassrls, rolcanlogin,
              (SELECT count(*)::int FROM pg_class WHERE relowner = r.oid) AS owned
       FROM pg_roles r WHERE rolname = 'workbot_app'`,
    );
    expect(rows).toEqual([
      { rolsuper: false, rolbypassrls: false, rolcanlogin: false, owned: 0 },
    ]);
  });

  it("forces row security on every table, with its tenant and policy", async () => {
    const { rows } = await db.query<{ name: string; safe: boolean }>(
      `SELECT c.relname AS name,
              c.relrowsecurity AND c.relforcerowsecurity
              AND EXISTS (SELECT 1 FROM pg_attribute a
                          WHERE a.attrelid = c.oid AND a.attname = 'tenant'
                            AND a.attnotnull)
              AND EXISTS (SELECT 1 FROM pg_policy p
                          WHERE p.polrelid = c.oid
                            AND p.polname = 'tenant_only') AS safe
       FROM pg_class c
       WHERE c.relnamespace = current_schema()::regnamespace
         AND c.relkind IN ('r', 'p')`,
    );
    expect(rows.map((row) => row.name)).toContain("vendors");
    expect(rows.filter((row) => !row.safe)).toEqual([]);
  });

  it("applies twice, and covers a table added since", async () => {
    await asOwner(async () => {
      await db.exec("CREATE TABLE added_later (id serial, text text)");
      await db.exec(SCHEMA);
      await db.exec(SCHEMA);
    });
    await tenant("a");
    await db.query("INSERT INTO added_later (text) VALUES ('a')");
    await tenant("b");
    expect((await db.query("SELECT * FROM added_later")).rows).toEqual([]);
  });

  it("makes no policy again when nothing is missing", async () => {
    // A new oid would mean a DROP or CREATE, which locks the table.
    const policies = async () =>
      (await db.query("SELECT oid FROM pg_policy ORDER BY oid")).rows;
    const before = await policies();
    await asOwner(() => db.exec(SCHEMA));
    expect(await policies()).toEqual(before);
  });

  it("leaves LangGraph's checkpoint tables to writers with no tenant", async () => {
    await asOwner(async () => {
      await db.exec("CREATE TABLE checkpoints (thread_id text)");
      await db.exec(SCHEMA);
      await db.exec("RESET app.tenant");
      await db.exec("INSERT INTO checkpoints VALUES ('t')");
    });
    const { rows } = await db.query(
      `SELECT relrowsecurity FROM pg_class
       WHERE oid = 'checkpoints'::regclass`,
    );
    expect(rows).toEqual([{ relrowsecurity: false }]);
    await asOwner(() => db.exec("DROP TABLE checkpoints"));
  });

  it("gives rows that had no tenant the one the schema is applied with", async () => {
    await asOwner(async () => {
      await db.exec("RESET app.tenant");
      await db.exec(
        "CREATE TABLE old (text text); INSERT INTO old VALUES ('x')",
      );
      // With no tenant to give it, the row stays nobody's.
      await db.exec(SCHEMA);
      await tenant("a");
      await db.exec(SCHEMA);
    });
    expect((await db.query("SELECT * FROM old")).rows).toEqual([
      { text: "x", tenant: "a" },
    ]);
  });
});

describe("query", () => {
  it("runs as workbot_app, for the deployment's customer", async () => {
    expect(
      await query(
        "SELECT current_user AS role, current_setting('app.tenant') AS tenant",
      ),
    ).toEqual([{ role: "workbot_app", tenant: config.customer }]);
  });
});
