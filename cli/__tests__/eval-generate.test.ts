import { describe, expect, it } from "vitest";

import { parseGenerateArgs } from "../eval-generate";

describe("parseGenerateArgs", () => {
  it("takes a task and a count", () => {
    expect(parseGenerateArgs(["--task", "triage", "--count", "18"])).toEqual({
      task: "triage",
      count: 18,
    });
  });

  it("refuses an unknown task or a count outside 1 to 50", () => {
    expect(() => parseGenerateArgs(["--task", "x", "--count", "1"])).toThrow(
      /--task/,
    );
    expect(() => parseGenerateArgs(["--task", "chat", "--count", "0"])).toThrow(
      /--count/,
    );
    expect(() => parseGenerateArgs(["--task", "chat"])).toThrow(/--count/);
  });
});
