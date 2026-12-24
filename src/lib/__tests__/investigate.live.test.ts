import { describe, expect, it } from "vitest";

import { investigate } from "@/lib/investigate";
import { aiModel } from "@/lib/routing";

// The research agent on the real API: run with npm run test:live, never
// npm test. A scripted model proves the wiring; only a real one shows whether
// the prompt and the tools work together. Signs in like the web chat: the
// key, or `ant auth login` without one. One question needs both kinds of
// source: the purchasing policy (how to buy from a new supplier, who
// approves) and a public store page (the price).

const MODEL = "claude-haiku-5-5";
const STORE =
  "https://books.toscrape.com/catalogue/a-light-in-the-attic_1000/index.html";

describe("investigate() on the real API", () => {
  it(`${MODEL} answers from the purchasing policy and a public store page`, async () => {
    const { report, findings, log, usage, run } = await investigate(
      `We want to buy the book on this page for the team: ${STORE}. What does it cost, how do we buy from a new supplier, and who approves it?`,
      aiModel("anthropic", MODEL),
      { limits: { dollars: 0.3 } },
    );
    console.info(
      `${log
        .map((e) =>
          e.kind === "thought"
            ? `… ${e.text}`
            : e.kind === "tool"
              ? `${e.failed ? "✗" : "⚙"} ${e.name} ${JSON.stringify(e.input)}`
              : `✓ ${e.outcome} ${e.steps} steps`,
        )
        .join(
          "\n",
        )}\n\n${report}\n\n(${run.stopped}; $${usage.dollars.toFixed(4)})`,
    );

    expect(run.stopped).toBe("answered");
    const tools = log.flatMap((e) => (e.kind === "tool" ? [e] : []));
    // It read the store page and the purchasing policy.
    expect(
      tools.some(
        (t) =>
          (t.name === "read_url" || t.name === "browse_site") &&
          JSON.stringify(t.input).includes("books.toscrape.com"),
      ),
    ).toBe(true);
    expect(
      tools.some(
        (t) =>
          t.name === "cat" && JSON.stringify(t.input).includes("purchasing"),
      ),
    ).toBe(true);
    expect(findings.length).toBeGreaterThan(0);
    // The price from the page, the approver and Finance from the policy,
    // each with a source in brackets.
    expect(report).toMatch(/51\.77/);
    expect(report).toMatch(/manager/i);
    expect(report).toMatch(/Finance/);
    expect(report).toMatch(/\[policies\/purchasing/);
    expect(report).toMatch(/\[https:\/\/books\.toscrape\.com/);
    expect(usage.dollars).toBeLessThan(0.3);
  }, 360_000);
});
