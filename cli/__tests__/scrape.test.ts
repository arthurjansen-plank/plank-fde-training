import { spawnSync } from "node:child_process";

import { describe, expect, it } from "vitest";

import { readArgs } from "../scrape";

const USAGE = /Usage: npm run scrape/;

describe("readArgs", () => {
  it("refuses a second URL", () => {
    expect(() => readArgs(["https://a.test", "https://b.test"])).toThrow(USAGE);
  });

  it("reads the URL and its options", () => {
    expect(readArgs(["https://a.test", "--pages", "2"])).toEqual({
      url: "https://a.test",
      pages: 2,
      limit: undefined,
      delayMs: 0,
      model: "claude-haiku-5-5",
    });
  });

  it.each([
    [[]],
    [["https://a.test", "--pages", "0"]],
    [["https://a.test", "--limit", "1.5"]],
    [["https://a.test", "--delay", "-1"]],
    [["https://a.test", "--nope"]],
  ])("refuses %j with the usage line", (argv) => {
    expect(() => readArgs(argv)).toThrow(USAGE);
  });
});

// Each case starts a new Node process, slow on a loaded machine.
describe("cli/scrape.ts", { timeout: 30_000 }, () => {
  const tsx = (...args: string[]) =>
    spawnSync("node_modules/.bin/tsx", args, { encoding: "utf8" });

  it("runs main() when run as a command", () => {
    const run = tsx("cli/scrape.ts");

    expect(run.stderr).toMatch(USAGE);
    expect(run.status).toBe(1);
  });

  it("does not run main() when imported", () => {
    const run = tsx("-e", 'import("./cli/scrape.ts")');

    expect(run.stderr).toBe("");
    expect(run.status).toBe(0);
  });
});
