import { describe, expect, it } from "vitest";

import { explain } from "@/lib/explainer";

// The reply pipeline on the real API, every agent on Haiku to keep it cheap:
// run with npm run test:live, never npm test. The SDK starts Claude Code,
// which reads ANTHROPIC_API_KEY from the environment.

const MODEL = "claude-haiku-5-5";

describe("explain() on the real API", () => {
  it(`${MODEL} researches, writes and edits a reply that explains the smaller refund`, async () => {
    const result = await explain(
      "Why was my refund only $200 when I paid $250?",
      {},
      undefined,
      MODEL,
    );
    const handoffs = result.trace
      .filter((e) => e.kind === "handoff")
      .map((e) => e.target);
    console.info(
      `${handoffs.join(" → ")}\n\n${result.approved ? "APPROVED" : "NOT APPROVED"}\n${result.reply}\n\n(${result.turns} turns, $${result.cost.toFixed(4)})`,
    );

    expect(result.error).toBeUndefined();
    // The researcher runs first; a writer runs before the last editor.
    expect(handoffs[0]).toBe("researcher");
    const lastEditor = handoffs.lastIndexOf("editor");
    expect(lastEditor).toBeGreaterThan(0);
    expect(handoffs.slice(0, lastEditor)).toContain("writer");
    // The researcher searched the knowledge base, then read what it found.
    const researcher = result.trace
      .filter((e) => e.agent === "researcher" && e.kind === "tool")
      .map((e) => e.target.replace(/^mcp__knowledge__/, ""));
    expect(researcher[0]).toBe("find");
    expect(researcher).toContain("cat");
    // Since Day 13 the FAQ explains a refund smaller than the price (the
    // restocking fee, shipping), besides the policy's $200 approval limit:
    // either is a right reason.
    expect(result.reply).toMatch(/200|restocking/i);
    expect(result.cost).toBeLessThan(0.15);
  }, 240_000);
});
