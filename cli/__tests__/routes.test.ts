import { describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({ chat: [] as unknown[][] }));

vi.mock("@/lib/route-eval", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/route-eval")>()),
  chatRun: (...args: unknown[]) => {
    calls.chat.push(args);
    return async () => ({ score: 1, cases: 0 });
  },
}));
vi.mock("@/lib/prompts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/prompts")>()),
  promptAt: async () => ({ text: "system" }),
}));

import { suiteFor } from "@/lib/eval-suite";

import { parseFlags, pick, runOf } from "../routes";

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

describe("parseFlags", () => {
  it("parses --smoke, off by default", () => {
    expect(parseFlags([]).smoke).toBe(false);
    expect(parseFlags(["--smoke", "--runs", "2"])).toMatchObject({
      smoke: true,
      runs: "2",
    });
  });
});

describe("runOf", () => {
  it("builds the chat run from the chat suite's cases", async () => {
    const suite = await suiteFor("chat", { smoke: true });
    await runOf(suite);
    expect(calls.chat).toHaveLength(1);
    expect(calls.chat[0][0]).toBe(suite.cases);
  });
});
