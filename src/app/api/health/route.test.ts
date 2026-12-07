import { beforeEach, describe, expect, it, vi } from "vitest";

// Records the order of calls, to prove connection() runs before config is read.
const calls = vi.hoisted(() => [] as string[]);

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

import { GET } from "./route";

describe("/api/health", () => {
  beforeEach(() => {
    calls.length = 0;
  });

  it("answers ok with the deployed commit", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok", commit: "abc1234" });
  });

  it("is never cached", async () => {
    const res = await GET();
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  it("waits for a real request before reading the configuration", async () => {
    await GET();
    // Without connection() first, Cache Components prerenders the route at build time.
    expect(calls).toEqual(["connection", "config"]);
  });

  it("makes no network call, so it can't fail because another service is down", async () => {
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
