import { describe, expect, it } from "vitest";

import { investigate } from "@/lib/investigate";
import { chatModel } from "@/lib/web-chat";

// The investigation agent on the real API: run with npm run test:live, never
// npm test. A scripted model proves the wiring; only a real one shows whether
// the prompt and the tools work together. Signs in like the web chat: the
// key, or `ant auth login` without one. No web tools, so it stays on policy.

const MODEL = "claude-haiku-5-5";
const LIMITS = { steps: 10, dollars: 0.1, seconds: 150 };

describe("investigate() on the real API", () => {
  it(`${MODEL} finds the refund limit in the refunds policy and reports it`, async () => {
    const log: string[] = [];
    const { report, findings, run } = await investigate({
      question: "Can a support agent approve a $250 refund alone?",
      model: chatModel({ provider: "anthropic", model: MODEL }),
      limits: LIMITS,
      braveSearchKey: "",
      on: {
        thought: (t) => log.push(`… ${t}`),
        tool: (c) =>
          log.push(
            `${c.failed ? "✗" : "⚙"} ${c.name} ${JSON.stringify(c.input)}`,
          ),
      },
    });
    console.info(
      `${log.join("\n")}\n\n${report}\n\n(${run.stopped}, ${run.steps} steps, $${run.usage.dollars.toFixed(6)})`,
    );

    expect(run.stopped).toBe("answered");
    const names = run.calls.map((c) => c.name);
    expect(names[0]).toBe("search_knowledge_base");
    expect(
      run.calls.some(
        (c) =>
          c.name === "read_policy" &&
          JSON.stringify(c.input).includes("refunds"),
      ),
    ).toBe(true);
    expect(names).toContain("save_finding");
    // It said what it was about to do (ReAct), at least once.
    expect(log.some((line) => line.startsWith("… "))).toBe(true);
    expect(findings.length).toBeGreaterThan(0);
    expect(names.at(-1)).toBe("write_report");
    // The answer cites the US$200 per-order limit.
    expect(report).toMatch(/\$?200/);
    expect(report.toLowerCase()).toContain("refund");
    expect(run.usage.dollars).toBeLessThan(LIMITS.dollars);
  }, 160_000);
});
