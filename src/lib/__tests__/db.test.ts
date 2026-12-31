import { afterEach, describe, expect, it, vi } from "vitest";

// A running dev server keeps its connection across hot reloads, so a merged
// migration changes SCHEMA under it. The schema here is a getter, so a test
// can change it the way a merge does.
const schema = vi.hoisted(() => ({ text: "" }));
vi.mock("@/lib/schema", () => ({
  get SCHEMA() {
    // What the real schema also does: query() runs as workbot_app.
    return `
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'workbot_app') THEN
          CREATE ROLE workbot_app;
        END IF;
      END $$;
      ${schema.text}
      GRANT SELECT, INSERT ON ALL TABLES IN SCHEMA public TO workbot_app;`;
  },
}));

afterEach(() => {
  globalThis.workbotDb = undefined;
});

describe("query", () => {
  it("applies a changed schema to the open connection before the next query", async () => {
    schema.text = "CREATE TABLE IF NOT EXISTS probe (x int);";
    const { query } = await import("@/lib/db");
    await query("insert into probe values (1)");
    const opened = globalThis.workbotDb;

    schema.text += " ALTER TABLE probe ADD COLUMN IF NOT EXISTS team text;";
    const rows = await query("select x, team from probe");

    expect(rows).toEqual([{ x: 1, team: null }]);
    expect(globalThis.workbotDb).toBe(opened); // the same connection, not a new one
  });

  it("runs a changed schema once when queries arrive together", async () => {
    schema.text = "CREATE TABLE IF NOT EXISTS runs (n int);";
    const { query } = await import("@/lib/db");
    await query("select 1");

    schema.text += " INSERT INTO runs VALUES (1);";
    await Promise.all([
      query("select 1"),
      query("select 1"),
      query("select 1"),
    ]);

    expect(await query("select count(*)::int as n from runs")).toEqual([
      { n: 1 },
    ]);
  });

  it("tries a failed schema again on the next query", async () => {
    schema.text = "CREATE TABLE IF NOT EXISTS later (x int);";
    const { query } = await import("@/lib/db");
    await query("select 1");

    schema.text += " ALTER TABLE missing ADD COLUMN y int;";
    await expect(query("select 1")).rejects.toThrow(/missing/);

    schema.text = "CREATE TABLE IF NOT EXISTS later (x int);";
    expect(await query("select 1 as ok")).toEqual([{ ok: 1 }]);
  });

  it("sends Postgres the role, tenant and statement as one batch", async () => {
    const sql = {
      unsafe: (text: string, params: unknown[]) => ({ text, params }),
      typed: (value: string) => value,
      begin: vi.fn(),
      batch: vi.fn(async () => [[], [{ ok: 1 }]]),
    };
    vi.resetModules();
    vi.doMock("postgres", () => ({ default: () => sql }));
    vi.doMock("@/lib/config", () => ({
      config: {
        customer: "acme",
        database: { driver: "postgres", url: "postgres://db" },
      },
    }));
    const { query } = await import("@/lib/db");

    expect(await query("select $1 as ok", [1])).toEqual([{ ok: 1 }]);
    expect(sql.batch.mock.calls).toEqual([
      [
        [
          {
            text: expect.stringContaining("set_config('role'"),
            params: ["workbot_app", "acme"],
          },
          { text: "select $1 as ok", params: [1] },
        ],
      ],
    ]);
    vi.doUnmock("postgres");
    vi.doUnmock("@/lib/config");
    vi.resetModules();
  });

  it("tries again after an exec that throws before it returns a promise", async () => {
    schema.text = "CREATE TABLE IF NOT EXISTS sync_throw (x int);";
    const { query } = await import("@/lib/db");
    await query("select 1");
    const db = await globalThis.workbotDb;
    if (!db) throw new Error("no connection");
    const exec = db.exec;
    // A connection opened by older code, as a dev server keeps across a reload.
    db.exec = () => {
      throw new TypeError("db.exec is not a function");
    };

    schema.text += " CREATE TABLE IF NOT EXISTS later_table (x int);";
    await expect(query("select 1")).rejects.toThrow(/not a function/);

    db.exec = exec;
    expect(await query("select count(*)::int as n from later_table")).toEqual([
      { n: 0 },
    ]);
  });
});
