import { beforeEach, describe, expect, it, vi } from "vitest";

// Records the order of calls, to prove connection() runs before config is read.
const calls = vi.hoisted(() => [] as string[]);
// What the database check answers in each test.
const database = vi.hoisted(() => ({ up: true }));

vi.mock("next/server", () => ({
  connection: vi.fn(async () => {
    calls.push("connection");
  }),
}));

vi.mock("@/lib/config", () => ({
  config: {
    deployment: {
      get commit() {
        calls.push("config");
        return "abc1234";
      },
    },
  },
}));

vi.mock("@/lib/db", () => ({
  checkDatabase: vi.fn(async () => {
    calls.push("database");
    return database.up;
  }),
}));

import { GET } from "../route";

describe("/api/health", () => {
  beforeEach(() => {
    calls.length = 0;
    database.up = true;
  });

  it("answers 200 ok with the deployed commit when the database answers", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      status: "ok",
      commit: "abc1234",
      database: "ok",
    });
  });

  it("answers 503 when the database is unreachable, still with the commit", async () => {
    database.up = false;
    const res = await GET();
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({
      status: "error",
      commit: "abc1234",
      database: "unreachable",
    });
  });

  it("is never cached, up or down", async () => {
    for (const up of [true, false]) {
      database.up = up;
      const res = await GET();
      expect(res.headers.get("Cache-Control")).toBe("no-store");
    }
  });

  it("waits for a real request before checking the database", async () => {
    await GET();
    // Without connection() first, Cache Components prerenders the route at
    // build time, and would bake one database answer into the build.
    expect(calls[0]).toBe("connection");
    expect(calls).toContain("database");
    expect(calls).toContain("config");
  });

  it("calls no other service, so only the app or its database can make it fail", async () => {
    // A tripwire: any fetch from the handler fails the test.
    const tripwire = vi.fn(() => {
      throw new Error("/api/health must not call the network");
    });
    vi.stubGlobal("fetch", tripwire);
    try {
      const res = await GET();
      expect(res.status).toBe(200);
      expect(tripwire).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
