import { describe, expect, it } from "vitest";

import { MAX_STEPS } from "@/lib/browse";

import { readArgs } from "../browse";

describe("readArgs", () => {
  it("names a --start that isn't an address", () => {
    expect(() => readArgs(["--start", "example.com", "find it"])).toThrow(
      /--start/,
    );
  });

  it.each(["localhost:3000", "ftp://example.com", "http://"])(
    "refuses --start %s and says what it accepts",
    (start) => {
      expect(() => readArgs(["--start", start, "find it"])).toThrow(
        /--start.*http:\/\/, https:\/\/ or file:\/\//,
      );
    },
  );

  it.each([
    "http://example.com",
    "https://example.com/a",
    "file:///tmp/portal.html",
  ])("accepts %s", (start) => {
    expect(readArgs(["--start", start, "find", "it"])).toEqual({
      start,
      task: "find it",
      model: "claude-haiku-5-5",
      maxSteps: MAX_STEPS,
      show: false,
    });
  });

  it.each([
    ["no task", ["--start", "https://example.com"]],
    ["no --start", ["find it"]],
    [
      "--max-steps below 1",
      ["--start", "https://example.com", "--max-steps", "0", "find it"],
    ],
  ])("answers %s with the usage line", (_, argv) => {
    expect(() => readArgs(argv)).toThrow(/^Usage: npm run browse/);
  });
});
