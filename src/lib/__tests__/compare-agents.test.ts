import { describe, expect, it } from "vitest";

import {
  answerCases,
  formatTable,
  oneAgent,
  type Row,
  summarize,
} from "@/lib/compare-agents";
import { loadGolden } from "@/lib/eval";
import { DONE_TOOL } from "@/lib/investigate";
import { priceOf } from "@/lib/providers";
import { mockAgentModel } from "@/test/mock-model";

const row = (
  id: string,
  design: Row["design"],
  score: number,
  dollars = 0.01,
  seconds = 10,
): Row => ({ id, design, score, dollars, seconds });

const ROWS: Row[] = [
  row("a", "delegating", 1, 0.02, 30),
  row("b", "delegating", 0.5, 0.04, 50),
  row("a", "one small", 1, 0.001, 5),
  row("b", "one small", 1, 0.003, 7),
];

describe("summarize", () => {
  it("gives each design's means, spread and detectable change", () => {
    const [delegating, small] = summarize(ROWS);
    expect(delegating).toMatchObject({ design: "delegating", n: 2, sd: 0.25 });
    expect(delegating.score).toBeCloseTo(0.75);
    expect(delegating.dollars).toBeCloseTo(0.03);
    expect(delegating.seconds).toBeCloseTo(40);
    // 1.96 · 0.25 · √(2/2)
    expect(delegating.detectable).toBeCloseTo(0.49);
    expect(small).toMatchObject({ design: "one small", score: 1, sd: 0 });
    expect(small.detectable).toBe(0);
  });

  it("has no detectable change for one question", () => {
    const [one] = summarize([row("a", "one large", 1)]);
    expect(one.detectable).toBeUndefined();
    expect(formatTable([row("a", "one large", 1)])).toContain(
      "| sd · detectable | 0.00 · n/a |",
    );
  });

  it("leaves out a design with no rows", () => {
    expect(summarize(ROWS).map((s) => s.design)).toEqual([
      "delegating",
      "one small",
    ]);
  });

  it("matches the course's example: 17 answers at sd 0.2 → 0.13", () => {
    const rows = Array.from({ length: 17 }, (_, i) =>
      row(`q${i}`, "one large", i % 2 === 0 ? 1 : 0.6),
    );
    const [s] = summarize(rows);
    expect(s.sd).toBeCloseTo(0.2, 1);
    expect(s.detectable).toBeCloseTo(1.96 * s.sd * Math.sqrt(2 / 17));
  });
});

describe("formatTable", () => {
  it("has a row per question, the means and the detectable change", () => {
    expect(formatTable(ROWS).split("\n")).toEqual([
      "| Question | delegating | one small |",
      "| --- | --- | --- |",
      "| a | 1.00 · $0.0200 · 30 s | 1.00 · $0.0010 · 5 s |",
      "| b | 0.50 · $0.0400 · 50 s | 1.00 · $0.0030 · 7 s |",
      "| **Mean** | **0.75** · $0.0300 · 40 s | **1.00** · $0.0020 · 6 s |",
      "| sd · detectable | 0.25 · 0.49 | 0.00 · 0.00 |",
    ]);
  });

  it("shows a dash for a design a question has no row for", () => {
    expect(formatTable([...ROWS, row("c", "one small", 1)])).toContain(
      "| c | – | 1.00 · $0.0100 · 10 s |",
    );
  });
});

describe("answerCases", () => {
  it("keeps the golden cases that ask for an answer", async () => {
    const cases = answerCases(await loadGolden());
    expect(cases).toHaveLength(13);
    expect(cases.every((c) => c.kind === "answer")).toBe(true);
  });
});

describe("oneAgent", () => {
  it("searches, saves and reports on its own, with its bill", async () => {
    const source = "policies/refunds#who-can-refund-what";
    const report = `No: up to US$200 per order alone [${source}].`;
    const model = mockAgentModel(
      { calls: [{ tool: "find", input: { query: "refund limit" } }] },
      {
        calls: [
          {
            tool: "save_finding",
            input: { text: "Up to US$200 per order.", source },
          },
        ],
      },
      { calls: [{ tool: DONE_TOOL, input: { report } }] },
    );
    const result = await oneAgent("Can support refund $250 alone?", model, {
      embedder: null,
    });
    expect(result.report).toBe(report);
    const haiku = priceOf("claude-haiku-5-5")!;
    const perCall =
      (10 * haiku.inputPerMillion + 5 * haiku.outputPerMillion) / 1_000_000;
    expect(result.dollars).toBeCloseTo(3 * perCall, 10);
  });

  it("reports what it saved when a limit stops it", async () => {
    const model = mockAgentModel({
      calls: [{ tool: "find", input: { query: "refund limit" } }],
    });
    const result = await oneAgent("Can support refund $250 alone?", model, {
      embedder: null,
    });
    expect(result.report).not.toBe("");
  });
});
