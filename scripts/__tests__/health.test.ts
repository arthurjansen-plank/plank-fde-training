import { spawn } from "node:child_process";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

import { afterEach, describe, expect, it } from "vitest";

import {
  checkHealth,
  DEFAULT_URL,
  formatResult,
  parseArgs,
} from "../health.mjs";

describe("parseArgs", () => {
  it("defaults to the local dev server", () => {
    expect(parseArgs([])).toEqual({ url: DEFAULT_URL });
  });

  it("takes --url as two words or one, and drops trailing slashes", () => {
    expect(parseArgs(["--url", "https://x.dev/"])).toEqual({
      url: "https://x.dev",
    });
    expect(parseArgs(["--url=https://x.dev//"])).toEqual({
      url: "https://x.dev",
    });
  });

  it("refuses unknown arguments and URLs without http(s)", () => {
    expect(() => parseArgs(["--bogus"])).toThrow("Unknown argument");
    expect(() => parseArgs(["--url", "x.dev"])).toThrow("http://");
    expect(() => parseArgs(["--url", "file:///etc/passwd"])).toThrow();
  });
});

describe("formatResult", () => {
  it("prints the all-up line", () => {
    expect(
      formatResult({
        ok: true,
        status: 200,
        ms: 18,
        body: { status: "ok", commit: "ec18923", database: "ok" },
      }),
    ).toBe("✓ app up · ✓ database ok · commit ec18923 · 200 in 18 ms");
  });

  it("says which part failed", () => {
    expect(
      formatResult({
        ok: false,
        status: 503,
        ms: 9,
        body: { status: "error", commit: "ec18923", database: "unreachable" },
      }),
    ).toBe("✓ app up · ✗ database unreachable · commit ec18923 · 503 in 9 ms");
    expect(
      formatResult({
        ok: false,
        status: null,
        ms: 3,
        body: null,
        reason: "unreachable",
      }),
    ).toBe("✗ app unreachable · no answer in 3 ms");
  });

  it("flags an answer that is not the health JSON, such as an HTML error page", () => {
    expect(formatResult({ ok: false, status: 502, ms: 5, body: null })).toBe(
      "✓ app up · ✗ unexpected answer · 502 in 5 ms",
    );
  });
});

describe("checkHealth", () => {
  it("never throws: a network failure and a timeout come back as results", async () => {
    const refused = await checkHealth("http://x", async () => {
      throw new TypeError("fetch failed");
    });
    expect(refused).toMatchObject({
      ok: false,
      status: null,
      reason: "unreachable",
    });

    const slow = await checkHealth("http://x", async () => {
      throw Object.assign(new Error("slow"), { name: "TimeoutError" });
    });
    expect(slow).toMatchObject({ ok: false, reason: "timed out" });
  });

  it("a 200 that isn't the health JSON is not ok", async () => {
    const html = await checkHealth(
      "http://x",
      async () => new Response("<html></html>", { status: 200 }),
    );
    expect(html.ok).toBe(false);
  });

  it("a 200 is ok only with the health JSON's database field", async () => {
    const answer = (body: unknown) =>
      checkHealth("http://x", async () => Response.json(body));

    expect((await answer({ status: "ok" })).ok).toBe(false);
    expect((await answer(null)).ok).toBe(false);
    expect((await answer({ status: "ok", database: "ok" })).ok).toBe(true);
  });
});

// The real command, run as `node scripts/health.mjs`, against a tiny server.
describe("npm run health, end to end", () => {
  let server: Server | undefined;
  afterEach(() => server?.close());

  async function serve(status: number, body: unknown): Promise<string> {
    server = createServer((_, res) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    });
    await new Promise<void>((resolve) =>
      server!.listen(0, "127.0.0.1", resolve),
    );
    return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  }

  function run(args: string[]): Promise<{ code: number | null; out: string }> {
    return new Promise((resolve) => {
      const child = spawn(process.execPath, ["scripts/health.mjs", ...args]);
      let out = "";
      child.stdout.on("data", (d) => (out += d));
      child.stderr.on("data", (d) => (out += d));
      child.on("close", (code) => resolve({ code, out }));
    });
  }

  it("exits 0 when the app answers 200", async () => {
    const base = await serve(200, {
      status: "ok",
      commit: "abc1234",
      database: "ok",
    });
    const { code, out } = await run(["--url", base]);
    expect(code).toBe(0);
    expect(out).toContain("✓ database ok · commit abc1234 · 200");
  });

  it("exits 1 when the database is down (503)", async () => {
    const base = await serve(503, {
      status: "error",
      commit: "abc1234",
      database: "unreachable",
    });
    const { code, out } = await run(["--url", base]);
    expect(code).toBe(1);
    expect(out).toContain("✗ database unreachable");
  });

  it("exits 1 when nothing answers, and 2 on a bad argument", async () => {
    expect((await run(["--url", "http://127.0.0.1:1"])).code).toBe(1);
    expect((await run(["--nope"])).code).toBe(2);
  });
});
