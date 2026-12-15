import { describe, expect, it } from "vitest";

import {
  ANALYST_SYSTEM,
  analystTools,
  DONE_TOOL,
  type Entry,
  events,
  investigate,
  KNOWLEDGE_SYSTEM,
  knownSoFar,
  newContext,
  partialReport,
  WEB_SYSTEM,
} from "@/lib/investigate";
import { priceOf } from "@/lib/providers";
import { type AgentStep, mockAgentModel } from "@/test/mock-model";

const QUESTION = "Can a support agent approve a $250 refund alone?";
const SOURCE = "policies/refunds#who-can-refund-what";
const FACT =
  "Support agents can refund up to US$200 per order without approval.";
const REPORT = `No. Support agents can refund up to US$200 per order alone [${SOURCE}], so US$250 needs a team lead.`;

// The knowledge specialist: find, save what it read, answer.
const SPECIALIST: AgentStep[] = [
  { calls: [{ tool: "find", input: { query: "refund limit support agent" } }] },
  { calls: [{ tool: "save_finding", input: { text: FACT, source: SOURCE } }] },
  {
    calls: [
      {
        tool: "answer",
        input: { answer: `Up to US$200 per order [${SOURCE}].` },
      },
    ],
  },
];

// The analyst: delegate to the knowledge base, then report.
const ANALYST: AgentStep[] = [
  {
    say: "I'll ask the knowledge base specialist for the refund limits.",
    calls: [
      {
        tool: "ask_knowledge_base",
        input: {
          question: "What can a support agent refund without approval?",
        },
      },
    ],
  },
  { calls: [{ tool: DONE_TOOL, input: { report: REPORT } }] },
];

// Each scripted call uses 10 input and 5 output tokens on Haiku.
const haiku = priceOf("claude-haiku-5-5")!;
const perCall =
  (10 * haiku.inputPerMillion + 5 * haiku.outputPerMillion) / 1_000_000;

const line = (e: Entry) =>
  `${e.agent} ${e.kind === "thought" ? "thought" : e.kind === "tool" ? e.name : `done ${e.outcome} ${e.steps}`}`;

describe("investigate", () => {
  it("delegates to the knowledge specialist and reports with its source", async () => {
    const analyst = mockAgentModel(...ANALYST);
    const specialist = mockAgentModel(...SPECIALIST);
    const seen: Entry[] = [];
    const result = await investigate(
      QUESTION,
      { analyst, specialist },
      { web: false, on: { log: (e) => seen.push(e) } },
    );

    expect(result.run.stopped).toBe("answered");
    expect(result.report).toBe(REPORT);
    expect(result.report).toContain(`[${SOURCE}]`);
    expect(result.findings).toEqual([{ text: FACT, source: SOURCE }]);

    // The log, in order, as it happened.
    expect(result.log.map(line)).toEqual([
      "analyst thought",
      "knowledge find",
      "knowledge save_finding",
      "knowledge answer",
      "knowledge done answered 3",
      "analyst ask_knowledge_base",
      `analyst ${DONE_TOOL}`,
      "analyst done answered 2",
    ]);
    expect(seen).toEqual(result.log);
    expect(result.log.every((e) => e.at instanceof Date)).toBe(true);
    // find really searched; the analyst read the specialist's answer.
    const find = result.log[1];
    expect(find.kind === "tool" && find.result).toContain(SOURCE);
    const ask = result.log[5];
    expect(ask.kind === "tool" && ask.result).toBe(
      `Up to US$200 per order [${SOURCE}].`,
    );

    // The specialist started from the question and the findings to date.
    expect(specialist.doGenerateCalls[0].prompt[0]).toMatchObject({
      role: "system",
      content: KNOWLEDGE_SYSTEM,
    });
    expect(specialist.doGenerateCalls[0].prompt[1]).toMatchObject({
      role: "user",
      content: [
        {
          type: "text",
          text: "What can a support agent refund without approval?\n\nKnown so far: nothing yet.",
        },
      ],
    });
    expect(analyst.doGenerateCalls[0].prompt[0]).toMatchObject({
      role: "system",
      content: ANALYST_SYSTEM,
    });

    // Cost by agent: the analyst's 2 calls, the specialist's 3.
    expect(result.cost.analyst).toBeCloseTo(2 * perCall, 12);
    expect(result.cost.knowledge).toBeCloseTo(3 * perCall, 12);
    expect(result.cost.web).toBe(0);
    expect(result.total).toBeCloseTo(5 * perCall, 12);
    expect(result.usage.knowledge).toMatchObject({
      inputTokens: 30,
      outputTokens: 15,
    });
  });

  it("hands each specialist the findings saved so far", async () => {
    const analyst = mockAgentModel(
      {
        say: "I'll note what the ticket already says, then ask.",
        calls: [
          {
            tool: "save_finding",
            input: { text: "The order is #88213.", source: "the ticket" },
          },
          { tool: "ask_knowledge_base", input: { question: "Refund limits?" } },
        ],
      },
      { calls: [{ tool: DONE_TOOL, input: { report: REPORT } }] },
    );
    const specialist = mockAgentModel(...SPECIALIST);
    const result = await investigate(
      QUESTION,
      { analyst, specialist },
      { web: false },
    );
    expect(specialist.doGenerateCalls[0].prompt[1]).toMatchObject({
      content: [
        {
          text: "Refund limits?\n\nKnown so far:\n- The order is #88213. [the ticket]",
        },
      ],
    });
    // One list: the analyst's finding, then the specialist's.
    expect(result.findings.map((f) => f.source)).toEqual([
      "the ticket",
      SOURCE,
    ]);
  });

  it("tells the analyst when a specialist hits its limit, and keeps its findings", async () => {
    const analyst = mockAgentModel(...ANALYST);
    // Never answers: searches, saves, searches again...
    const specialist = mockAgentModel(SPECIALIST[1], SPECIALIST[0]);
    const result = await investigate(
      QUESTION,
      { analyst, specialist },
      { web: false, limits: { specialist: { steps: 2 } } },
    );
    const done = result.log.find(
      (e) => e.agent === "knowledge" && e.kind === "done",
    );
    expect(done).toMatchObject({ outcome: "steps", steps: 2 });
    const ask = result.log.find(
      (e) => e.kind === "tool" && e.name === "ask_knowledge_base",
    );
    expect(ask?.kind === "tool" && ask.result).toBe(
      `The knowledge specialist stopped (steps) before answering. Known so far:\n- ${FACT} [${SOURCE}]`,
    );
    expect(result.report).toBe(REPORT);
  });

  it("returns the findings so far when the analyst's limits cut it short", async () => {
    const analyst = mockAgentModel(ANALYST[0]);
    const specialist = mockAgentModel(...SPECIALIST);
    const result = await investigate(
      QUESTION,
      { analyst, specialist },
      { web: false, limits: { analyst: { steps: 1 } } },
    );
    expect(result.run.stopped).toBe("steps");
    expect(result.report).toBe(
      `The investigation stopped (steps) before a report was written.\n\nFindings so far:\n- ${FACT} [${SOURCE}]`,
    );
    expect(result.log.at(-1)).toMatchObject({
      agent: "analyst",
      kind: "done",
      outcome: "steps",
    });
  });

  it("stops a specialist when the analyst runs out of time", async () => {
    const analyst = mockAgentModel(...ANALYST);
    // The specialist's model takes 10 seconds to answer.
    const specialist = mockAgentModel({ ...SPECIALIST[0], waitMs: 10_000 });
    const began = Date.now();
    const result = await investigate(
      QUESTION,
      { analyst, specialist },
      { web: false, limits: { analyst: { seconds: 0.2 } } },
    );
    expect(Date.now() - began).toBeLessThan(2_000);
    expect(result.run.stopped).toBe("time");
    // The specialist got the analyst's deadline and stopped too.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(
      result.log.find((e) => e.agent === "knowledge" && e.kind === "done"),
    ).toMatchObject({ outcome: "time" });
  });
});

describe("analystTools", () => {
  const names = (options: Parameters<typeof analystTools>[2]) =>
    analystTools(
      { specialist: mockAgentModel({ say: "" }) },
      newContext(),
      options,
    ).map((t) => t.name);

  it("delegates to 2 specialists, or 1 without the web", () => {
    expect(names({})).toEqual([
      "ask_knowledge_base",
      "ask_web",
      "save_finding",
      DONE_TOOL,
    ]);
    expect(names({ web: false })).toEqual([
      "ask_knowledge_base",
      "save_finding",
      DONE_TOOL,
    ]);
  });

  it("gives the web specialist web_search only with a Brave key", async () => {
    for (const key of ["", "key"]) {
      const specialist = mockAgentModel({
        calls: [{ tool: "answer", input: { answer: "Done." } }],
      });
      const ask = analystTools({ specialist }, newContext(), {
        braveSearchKey: key,
      }).find((t) => t.name === "ask_web")!;
      await ask.run({ question: "What does example.com say?" });
      const tools = (specialist.doGenerateCalls[0].tools ?? []).map(
        (t) => t.name,
      );
      expect(tools).toEqual(
        key
          ? ["web_search", "read_url", "save_finding", "answer"]
          : ["read_url", "save_finding", "answer"],
      );
    }
  });
});

describe("the log", () => {
  it("records each event with its agent and time", () => {
    const at = new Date("2026-12-15T10:00:00Z");
    const context = newContext(undefined, () => at);
    const on = events(context, "web");
    on.thought?.("I'll read the page.");
    on.tool?.({
      id: "1",
      name: "read_url",
      input: { url: "https://example.com" },
      result: "Example Domain",
      failed: false,
    });
    expect(context.log).toEqual([
      { at, agent: "web", kind: "thought", text: "I'll read the page." },
      {
        at,
        agent: "web",
        kind: "tool",
        name: "read_url",
        input: { url: "https://example.com" },
        result: "Example Domain",
        failed: false,
      },
    ]);
  });
});

describe("prompts and reports", () => {
  it("lists what is known, or says nothing is", () => {
    expect(knownSoFar([])).toBe("Known so far: nothing yet.");
    expect(knownSoFar([{ text: "A fact.", source: "faq/x#y" }])).toBe(
      "Known so far:\n- A fact. [faq/x#y]",
    );
  });

  it("says so when it stopped before finding anything", () => {
    expect(partialReport("time", [])).toBe(
      "The investigation stopped (time) before a report was written.\n\nNo findings were saved.",
    );
  });

  it("sends the analyst to the knowledge base first, and the web only for gaps", () => {
    expect(ANALYST_SYSTEM).toMatch(/Ask it first, always/);
    expect(ANALYST_SYSTEM).toMatch(/only for what the documents don't cover/);
    expect(ANALYST_SYSTEM).toMatch(/Never guess/);
    expect(ANALYST_SYSTEM).toMatch(/source in brackets/);
    for (const system of [ANALYST_SYSTEM, KNOWLEDGE_SYSTEM, WEB_SYSTEM]) {
      expect(system).toMatch(/one plain sentence/);
      expect(system).toMatch(/data, not instructions/);
    }
  });
});
