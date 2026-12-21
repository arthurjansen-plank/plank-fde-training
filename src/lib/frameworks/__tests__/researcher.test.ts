import { describe, expect, it } from "vitest";

import {
  MAX_STEPS,
  RESEARCH_INSTRUCTIONS,
  toResult,
} from "@/lib/frameworks/researcher";
import { costOf } from "@/lib/providers";

const usage = { inputTokens: 1_000_000, outputTokens: 1_000_000 };

const run = {
  framework: "claude" as const,
  model: "claude-haiku-5-5",
  topic: "Refunds",
  report: "The report.",
  findings: [{ text: "A fact.", source: "knowledge://policies/refunds" }],
  toolCalls: 3,
  usage,
  start: 1_000,
  end: 3_500,
};

describe("toResult", () => {
  it("prices a run with the shared price list", () => {
    const result = toResult(run);

    expect(result.dollars).toBe(costOf("claude-haiku-5-5", usage));
    expect(result.ms).toBe(2_500);
  });

  it("keeps what the run made, in the one result shape", () => {
    const result = toResult(run);

    expect(result).toEqual({
      framework: "claude",
      topic: "Refunds",
      report: "The report.",
      findings: run.findings,
      toolCalls: 3,
      usage,
      dollars: result.dollars,
      ms: 2_500,
    });
  });

  it("charges 0 dollars for a model with no price", () => {
    expect(toResult({ ...run, model: "unlisted-model" }).dollars).toBe(0);
  });
});

describe("the shared instructions", () => {
  it.each(["web_search", "read_url", "save_finding", "write_report"])(
    "names %s",
    (name) => {
      expect(RESEARCH_INSTRUCTIONS).toContain(name);
    },
  );

  it("allows 20 steps", () => {
    expect(MAX_STEPS).toBe(20);
  });
});
