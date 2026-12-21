import { describe, expect, it } from "vitest";

import { readArgs } from "../extract";

describe("readArgs", () => {
  it("a kind without --as is refused", () => {
    expect(() => readArgs(["a.pdf", "invoice"])).toThrow(/--as/);
    expect(() => readArgs(["a.pdf", "invoice"])).toThrow(/--as invoice/);
  });

  it("takes the kind from --as", () => {
    expect(readArgs(["a.pdf", "--as", "invoice"])).toEqual({
      target: "a.pdf",
      as: "invoice",
      model: "claude-haiku-5-5",
    });
  });

  it("takes a model, and leaves the kind out without --as", () => {
    expect(readArgs(["a.pdf", "--model", "claude-sonnet-5-5"])).toEqual({
      target: "a.pdf",
      as: undefined,
      model: "claude-sonnet-5-5",
    });
  });

  it.each([
    { argv: [] },
    { argv: ["a.pdf", "b.pdf"] },
    { argv: ["a.pdf", "--as", "recipe"] },
    { argv: ["a.pdf", "--kind", "invoice"] },
  ])("throws the usage line for $argv", ({ argv }) => {
    expect(() => readArgs(argv)).toThrow(/Usage: npm run extract/);
  });
});
