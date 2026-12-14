import { describe, expect, it } from "vitest";

import { explain } from "@/lib/explainer";

// The reply pipeline on the real API, every agent on Haiku to keep it cheap:
// run with npm run test:live, never npm test. The SDK starts Claude Code,
// which reads ANTHROPIC_API_KEY from the environment.

const MODEL = "claude-haiku-5-5";

describe("explain() on the real API", () => {
  it(`${MODEL} researches, writes and edits a reply that cites the $200 limit`, async () => {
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
    // The researcher used the knowledge base.
    expect(
      result.trace.some(
        (e) => e.agent === "researcher" && e.target.endsWith("read_policy"),
      ),
    ).toBe(true);
    expect(result.reply).toContain("200");
    expect(result.cost).toBeLessThan(0.15);
  }, 240_000);
});
