import { describe, expect, it } from "vitest";

import { pick } from "../routes";

describe("pick", () => {
  it("is every value without the flag, one when named, and refuses the rest", () => {
    const all = ["chat", "triage", "extract"] as const;
    expect(pick("task", undefined, all)).toEqual(["chat", "triage", "extract"]);
    expect(pick("task", "triage", all)).toEqual(["triage"]);
    expect(() => pick("task", "summarize", all)).toThrow(
      "--task is one of chat, triage, extract.",
    );
  });
});
