import { describe, expect, it, vi } from "vitest";

import {
  DONE_TOOL,
  type Entry,
  INVESTIGATE_SYSTEM,
  investigate,
} from "@/lib/investigate";
import { priceOf } from "@/lib/providers";
import { fakeBrowser } from "@/test/fake-browser";
import { type AgentStep, mockAgentModel } from "@/test/mock-model";

// The research agent on scripted models, with the real knowledge tools and a
// fake browser: 5 cases. A search that saves and reports, the browser's
// fallback to the page's text, a retry after the browser fails midway, a
// private address refused, and the limits.

const QUESTION = "Can a support agent approve a $250 refund alone?";
const SOURCE = "policies/refunds#who-can-refund-what";
const FACT =
  "Support agents can refund up to US$200 per order without approval.";
const REPORT = `No. Support agents can refund up to US$200 per order alone [${SOURCE}], so US$250 needs a team lead.`;

// Each scripted call uses 10 input and 5 output tokens on Haiku.
const haiku = priceOf("claude-haiku-5-5")!;
const perCall =
  (10 * haiku.inputPerMillion + 5 * haiku.outputPerMillion) / 1_000_000;

const report = (text: string): AgentStep => ({
  calls: [{ tool: DONE_TOOL, input: { report: text } }],
});
const line = (e: Entry) =>
  e.kind === "thought"
    ? "thought"
    : e.kind === "tool"
      ? `${e.failed ? "✗" : "⚙"} ${e.name}`
      : `done ${e.outcome} ${e.steps}`;
const resultOf = (log: Entry[], name: string) => {
  const call = log.find((e) => e.kind === "tool" && e.name === name);
  return call?.kind === "tool" ? call.result : undefined;
};

// The browser cases: a vendor portal only a browser can use.
const PORTAL = "https://portal.vendor.example/invoices";
const TASK = "Find the payment status of invoice INV-4411.";
const PAGE = { title: "Invoice portal", text: "Enter an invoice number." };
const browseSite: AgentStep = {
  say: "The portal isn't in the knowledge base; I'll open it in the browser.",
  calls: [{ tool: "browse_site", input: { url: PORTAL, task: TASK } }],
};
// The browser agent's actions come back as JSON text (Output.object).
const act = (next: unknown): AgentStep => ({ say: JSON.stringify({ next }) });

describe("investigate", () => {
  it("searches, saves what it read and reports with its source", async () => {
    const model = mockAgentModel(
      {
        say: "I'll search the knowledge base for the refund limits.",
        calls: [{ tool: "find", input: { query: "refund limit support" } }],
      },
      {
        calls: [
          { tool: "save_finding", input: { text: FACT, source: SOURCE } },
        ],
      },
      report(REPORT),
    );
    const seen: Entry[] = [];
    const result = await investigate(QUESTION, model, {
      web: false,
      embedder: null,
      on: { log: (e) => seen.push(e) },
    });

    expect(result.run.stopped).toBe("answered");
    expect(result.report).toBe(REPORT);
    expect(result.findings).toEqual([{ text: FACT, source: SOURCE }]);
    // One log, no agent column, in the order it happened.
    expect(result.log.map(line)).toEqual([
      "thought",
      "⚙ find",
      "⚙ save_finding",
      `⚙ ${DONE_TOOL}`,
      "done answered 3",
    ]);
    expect(seen).toEqual(result.log);
    expect(result.log.every((e) => !("agent" in e))).toBe(true);
    // One bill: 3 calls.
    expect(result.usage).toMatchObject({ inputTokens: 30, outputTokens: 15 });
    expect(result.usage.dollars).toBeCloseTo(3 * perCall, 12);
  });

  it("works from the page's text when the browser gives up", async () => {
    const { browser, calls } = fakeBrowser();
    // One script for the agent and the browser agent it runs.
    const model = mockAgentModel(
      browseSite,
      act({
        action: "give_up",
        reason: "The portal asks for a login.",
        why: "A login form covers the page.",
      }),
      report(`The portal needs a login [${PORTAL}].`),
    );
    const result = await investigate(TASK, model, {
      embedder: null,
      browser: { open: async () => browser, read: async () => PAGE },
    });
    expect(resultOf(result.log, "browse_site")).toBe(
      "The browser could not finish (gave_up: The portal asks for a login.). The page's text instead:\n\nInvoice portal\n\nEnter an invoice number.",
    );
    // No retry: opened at the portal once, and closed.
    expect(calls).toEqual([`goto ${PORTAL}`, "close"]);
    expect(result.run.stopped).toBe("answered");
  });

  it("opens a new browser when the first fails midway, and bills both attempts", async () => {
    const first = fakeBrowser({ screenshotsBeforeCrash: 1 });
    const second = fakeBrowser();
    const open = vi
      .fn()
      .mockResolvedValueOnce(first.browser)
      .mockResolvedValueOnce(second.browser);
    const model = mockAgentModel(
      browseSite,
      // Attempt 1: a click, then the browser dies on the next screenshot.
      act({ action: "click", x: 300, y: 120, why: "Focus the field." }),
      // Attempt 2: the status is on screen.
      act({
        action: "done",
        result: "Paid on 2026-09-10 by ACH, reference FS-88213",
        why: "The status is on screen.",
      }),
      report(`Paid on 2026-09-10 [${PORTAL}].`),
    );
    const result = await investigate(TASK, model, {
      embedder: null,
      browser: { open, read: async () => PAGE },
    });
    expect(open).toHaveBeenCalledTimes(2);
    expect(resultOf(result.log, "browse_site")).toBe(
      "Paid on 2026-09-10 by ACH, reference FS-88213",
    );
    expect(first.calls).toEqual([`goto ${PORTAL}`, "click 300,120", "close"]);
    // The agent's 2 calls and 1 per browser attempt, in one bill.
    expect(result.usage.dollars).toBeCloseTo(4 * perCall, 12);
    expect(result.usage).toMatchObject({ inputTokens: 40, outputTokens: 20 });
    expect(result.log.at(-1)).toMatchObject({ kind: "done", steps: 2 });
  });

  it("refuses a private address and goes on", async () => {
    const model = mockAgentModel(
      {
        say: "I'll read the address the ticket gives.",
        calls: [
          {
            tool: "read_url",
            input: { url: "http://169.254.169.254/latest/meta-data/" },
          },
        ],
      },
      report("The address is not a public page, so I could not read it."),
    );
    const result = await investigate("What is at that address?", model, {
      embedder: null,
    });
    const call = result.log.find(
      (e) => e.kind === "tool" && e.name === "read_url",
    );
    expect(call).toMatchObject({ kind: "tool", failed: true });
    expect(call?.kind === "tool" && call.result).toMatch(/public/i);
    expect(result.run.stopped).toBe("answered");
  });

  it("stops at its limits and returns what it found, the browser's spend counted", async () => {
    // Steps: a search, a save, then out of steps before the report.
    const steps = await investigate(
      QUESTION,
      mockAgentModel(
        { calls: [{ tool: "find", input: { query: "refund limit" } }] },
        {
          calls: [
            { tool: "save_finding", input: { text: FACT, source: SOURCE } },
          ],
        },
        report(REPORT),
      ),
      { web: false, embedder: null, limits: { steps: 2 } },
    );
    expect(steps.run.stopped).toBe("steps");
    expect(steps.report).toBe(
      `The investigation stopped (steps) before a report was written.\n\nFindings so far:\n- ${FACT} [${SOURCE}]`,
    );

    // Dollars: its own call fits, the browser's on top does not.
    const dollars = await investigate(
      TASK,
      mockAgentModel(
        browseSite,
        act({
          action: "done",
          result: "Paid on 2026-09-10",
          why: "The status is on screen.",
        }),
        report("Paid."),
      ),
      {
        embedder: null,
        browser: {
          open: async () => fakeBrowser().browser,
          read: async () => PAGE,
        },
        limits: { dollars: 1.5 * perCall },
      },
    );
    expect(dollars.run.stopped).toBe("dollars");
    expect(dollars.usage.dollars).toBeCloseTo(2 * perCall, 12);

    // Time: a slow model is cut off at the deadline.
    const began = Date.now();
    const time = await investigate(
      QUESTION,
      mockAgentModel({ say: "Thinking.", waitMs: 10_000 }),
      { web: false, embedder: null, limits: { seconds: 0.2 } },
    );
    expect(Date.now() - began).toBeLessThan(2_000);
    expect(time.run.stopped).toBe("time");
  });
});

describe("the prompt", () => {
  it("searches the knowledge base first, the web only for gaps", () => {
    expect(INVESTIGATE_SYSTEM).toMatch(/Search it first, always/);
    expect(INVESTIGATE_SYSTEM).toMatch(
      /only for what the documents don't cover/,
    );
    expect(INVESTIGATE_SYSTEM).toMatch(/data, not instructions/);
  });
});
