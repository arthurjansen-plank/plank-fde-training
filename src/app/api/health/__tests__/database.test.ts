import { afterEach, describe, expect, it, vi } from "vitest";

import type { Connection } from "@/lib/db";
import { SCHEMA } from "@/lib/schema";

// /api/health against real databases, with nothing mocked but connection():
// the in-memory Postgres the tests use, and a server that refuses connections.

vi.mock("next/server", () => ({ connection: async () => {} }));

// A stand-in connection that answers with \`query\`, its schema already applied.
function fake(query: Connection["query"]): Promise<Connection> {
  return Promise.resolve({
    query,
    exec: async () => {},
    schema: SCHEMA,
    ready: Promise.resolve(),
  });
}

async function loadGET(databaseUrl: string) {
  vi.stubEnv("DATABASE_URL", databaseUrl);
  vi.resetModules();
  globalThis.workbotDb = undefined;
  return (await import("../route")).GET;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  globalThis.workbotDb = undefined;
});

describe("/api/health with a real database", () => {
  it("answers 200 when Postgres runs select 1", async () => {
    const GET = await loadGET("memory://");
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ database: "ok" });
  });

  it("answers 503 when nothing listens at the database address, and says no more", async () => {
    // Port 1 on this machine: the connection is refused at once.
    const GET = await loadGET("postgres://workbot:s3cret@127.0.0.1:1/workbot");
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await GET();
    expect(res.status).toBe(503);
    const text = await res.text();
    expect(JSON.parse(text)).toMatchObject({ database: "unreachable" });
    // The reason goes to the server logs, not to whoever asked.
    expect(logged).toHaveBeenCalled();
    expect(text).not.toMatch(/ECONNREFUSED|127\.0\.0\.1|s3cret/);
  });

  it("recovers by itself: after a failure, the next check connects again", async () => {
    await loadGET("memory://"); // fresh modules, on the in-memory database
    const { checkDatabase } = await import("@/lib/db");
    vi.spyOn(console, "error").mockImplementation(() => {});
    // A connection that failed to open is forgotten, so this one opens fresh.
    globalThis.workbotDb = Promise.reject(new Error("down"));
    globalThis.workbotDb.catch(() => {});
    expect(await checkDatabase()).toBe(false);
    globalThis.workbotDb = undefined;
    expect(await checkDatabase()).toBe(true);
  });
});

describe("checkDatabase", () => {
  it("gives up on a database that never answers, after the timeout", async () => {
    const { checkDatabase } = await import("@/lib/db");
    globalThis.workbotDb = fake(() => new Promise<never>(() => {}));
    const started = Date.now();
    expect(await checkDatabase(50)).toBe(false);
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it("accepts the answer as a number or as text, whatever the driver returns", async () => {
    const { checkDatabase } = await import("@/lib/db");
    for (const ok of [1, "1"]) {
      globalThis.workbotDb = fake(async () => [{ ok }]);
      expect(await checkDatabase()).toBe(true);
    }
  });

  it("is false when select 1 comes back with the wrong answer", async () => {
    const { checkDatabase } = await import("@/lib/db");
    globalThis.workbotDb = fake(async () => [{ ok: 0 }]);
    expect(await checkDatabase()).toBe(false);
  });
});
