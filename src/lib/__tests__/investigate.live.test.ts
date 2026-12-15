import { describe, expect, it } from "vitest";

import { investigate } from "@/lib/investigate";
import { chatModel } from "@/lib/web-chat";

// The investigation agent on the real API: run with npm run test:live, never
// npm test. A scripted model proves the wiring; only a real one shows whether
// the prompt and the tools work together. Signs in like the web chat: the
// key, or `ant auth login` without one. No web specialist, so it stays on policy.

const MODEL = "claude-haiku-5-5";
const LIMITS = { steps: 10, dollars: 0.1, seconds: 240 };

describe("investigate() on the real API", () => {
  it(`${MODEL} as analyst and specialist finds the refund limit and reports it`, async () => {
    const model = chatModel({ provider: "anthropic", model: MODEL });
    const { report, findings, log, cost, total, run } = await investigate(
      "Can a support agent approve a $250 refund alone?",
      { analyst: model, specialist: model },
      { web: false, limits: { analyst: LIMITS } },
    );
    const show = log.map((e) =>
      e.kind === "thought"
        ? `${e.agent} … ${e.text}`
        : e.kind === "tool"
          ? `${e.agent} ${e.failed ? "✗" : "⚙"} ${e.name} ${JSON.stringify(e.input)}`
          : `${e.agent} ✓ ${e.outcome} ${e.steps} steps`,
    );
    console.info(
      `${show.join("\n")}\n\n${report}\n\n(${run.stopped}; analyst $${cost.analyst.toFixed(4)}, knowledge $${cost.knowledge.toFixed(4)}; $${total.toFixed(4)} in all)`,
    );

    expect(run.stopped).toBe("answered");
    // The analyst delegated; the specialist searched and read the policy.
    const tools = log.flatMap((e) =>
      e.kind === "tool"
        ? [{ agent: e.agent, name: e.name, input: e.input }]
        : [],
    );
    expect(
      tools.some(
        (t) => t.agent === "analyst" && t.name === "ask_knowledge_base",
      ),
    ).toBe(true);
    expect(
      tools.some((t) => t.agent === "knowledge" && t.name === "find"),
    ).toBe(true);
    expect(
      tools.some(
        (t) =>
          t.agent === "knowledge" &&
          t.name === "cat" &&
          JSON.stringify(t.input).includes("refunds"),
      ),
    ).toBe(true);
    expect(findings.length).toBeGreaterThan(0);
    // The answer cites the US$200 per-order limit and a source in brackets.
    expect(report).toMatch(/\$?200/);
    expect(report).toMatch(/\[[a-z]+\/[a-z-]+/);
    expect(cost.knowledge).toBeGreaterThan(0);
    expect(total).toBeLessThan(0.3);
  }, 300_000);
});
