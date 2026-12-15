import { beforeAll, describe, expect, it, vi } from "vitest";

import {
  answerAgent,
  answerTopK,
  compareRetrieval,
  formatRow,
  grade,
  QUESTIONS,
  type Question,
  sectionPaths,
  TOP_K,
  TOP_K_SYSTEM,
  topKPrompt,
  totals,
} from "@/lib/compare-retrieval";
import { paced } from "@/lib/embeddings";
import { find, indexKnowledge } from "@/lib/knowledge";
import { mockAgentModel, mockTextModel } from "@/test/mock-model";

// Both retrieval ways on scripted models, over the real documents indexed by
// words in the in-memory Postgres: nothing leaves the test.

const REFUND: Question = QUESTIONS[0];
let SECTIONS: Set<string>;

beforeAll(async () => {
  await indexKnowledge();
  SECTIONS = await sectionPaths();
});

describe("the questions", () => {
  it("are 10, each with facts, sources that exist and a reason", async () => {
    expect(QUESTIONS).toHaveLength(10);
    const { listDocuments } = await import("@/lib/knowledge");
    const paths = new Set((await listDocuments()).map((d) => d.path));
    for (const q of QUESTIONS) {
      expect(q.facts.length, q.question).toBeGreaterThan(0);
      expect(q.why, q.question).not.toBe("");
      for (const source of q.sources) expect(paths, source).toContain(source);
    }
  });
});

describe("grade", () => {
  it("is correct only with every fact stated and a source cited", () => {
    const ok = "Up to US$200 per order [policies/refunds#who-can-refund-what].";
    expect(grade(ok, REFUND, SECTIONS)).toEqual({
      correct: true,
      stated: [true],
      cites: true,
    });
    expect(grade("Up to US$200 per order.", REFUND, SECTIONS)).toMatchObject({
      correct: false,
      cites: false,
    });
    expect(
      grade("It depends [policies/refunds#how-to-refund].", REFUND, SECTIONS),
    ).toMatchObject({ correct: false, stated: [false], cites: true });
  });

  it("counts a section's path as a citation, not the document's alone", () => {
    expect(
      grade("I checked policies/refunds: up to US$200.", REFUND, SECTIONS),
    ).toMatchObject({ correct: false, cites: false });
    expect(
      grade("Up to US$200 (policies/refunds-old#who).", REFUND, SECTIONS).cites,
    ).toBe(false);
    // A section that doesn't exist, in the right document.
    expect(
      grade("Up to US$200 [policies/refunds#made-up].", REFUND, SECTIONS).cites,
    ).toBe(false);
    // A real section, but of a document that doesn't hold the answer.
    expect(
      grade("Up to US$200 [it/vpn#when-the-vpn-is-required].", REFUND, SECTIONS)
        .cites,
    ).toBe(false);
    expect(
      grade(
        "Up to US$200 (Source: policies/refunds#who-can-refund-what)",
        REFUND,
        SECTIONS,
      ).correct,
    ).toBe(true);
  });
});

describe("answerTopK", () => {
  it("pastes the 5 closest chunks into one call and grades the answer", async () => {
    const model = mockTextModel(
      "Up to US$200 per order [policies/refunds#who-can-refund-what].",
    );
    const answer = await answerTopK(REFUND, model, undefined, SECTIONS);
    expect(answer.trail).toHaveLength(TOP_K);
    expect(answer.trail[0]).toBe("policies/refunds#who-can-refund-what");
    expect(answer.steps).toBe(1);
    expect(answer.grade.correct).toBe(true);
    expect(answer.tokens.input).toBeGreaterThan(0);

    const [call] = model.doGenerateCalls;
    expect(call.prompt[0]).toMatchObject({
      role: "system",
      content: TOP_K_SYSTEM,
    });
    const prompt = JSON.stringify(call.prompt[1]);
    for (const id of answer.trail) expect(prompt).toContain(`path=\\"${id}\\"`);
  });

  it("puts each chunk under its path, then the question", async () => {
    const { hits } = await find(REFUND.question, undefined, undefined, 2);
    const prompt = topKPrompt("Q?", hits);
    expect(prompt).toMatch(/^<section path="policies\/refunds#/);
    expect(prompt.match(/<section /g)).toHaveLength(2);
    expect(prompt.endsWith("\n\nQuestion: Q?")).toBe(true);
  });
});

describe("answerAgent", () => {
  it("runs the analyst, which asks the knowledge specialist, and grades its report", async () => {
    // One model for both agents, so one script: the analyst delegates, the
    // specialist finds, reads and answers, then the analyst reports.
    const model = mockAgentModel(
      {
        calls: [
          { tool: "ask_knowledge_base", input: { question: "Refund limit?" } },
        ],
      },
      { calls: [{ tool: "find", input: { query: "refund limit" } }] },
      {
        calls: [
          {
            tool: "cat",
            input: { path: "policies/refunds#who-can-refund-what" },
          },
        ],
      },
      { calls: [{ tool: "answer", input: { answer: "Up to US$200." } }] },
      {
        calls: [
          {
            tool: "write_report",
            input: {
              report:
                "Up to US$200 per order [policies/refunds#who-can-refund-what].",
            },
          },
        ],
      },
    );
    const answer = await answerAgent(REFUND, model, null, SECTIONS);
    expect(answer.grade.correct).toBe(true);
    // 2 analyst calls and 3 specialist calls.
    expect(answer.steps).toBe(5);
    expect(answer.trail.map((t) => t.split(" ").slice(0, 2).join(" "))).toEqual(
      [
        "knowledge find",
        "knowledge cat",
        "knowledge answer",
        "analyst ask_knowledge_base",
        "analyst write_report",
      ],
    );
    expect(answer.tokens.dollars).toBeGreaterThan(0);
  });
});

describe("compareRetrieval and totals", () => {
  it("answers each question both ways and adds up the grades and tokens", async () => {
    const onPair = vi.fn();
    const pairs = await compareRetrieval({
      questions: [REFUND],
      model: mockAgentModel({
        say: "Up to US$200 per order [policies/refunds#who-can-refund-what].",
      }),
      embedder: undefined,
      onPair,
    });
    expect(pairs).toHaveLength(1);
    expect(onPair).toHaveBeenCalledWith(pairs[0], 0);
    const t = totals([pairs[0].topK, pairs[0].agent]);
    expect(t.correct).toBe(2);
    expect(t.tokens.input).toBe(
      pairs[0].topK.tokens.input + pairs[0].agent.tokens.input,
    );
    // The row ends in both columns' dollars: top-5's, then the analyst's.
    const row = formatRow(1, pairs[0]);
    expect(row).toMatch(
      /^Q1 {3}top-5 ✓ {2}analyst ✓ +\$\d\.\d{4} +\$\d\.\d{4}$/,
    );
    expect(row.endsWith(`$${pairs[0].agent.tokens.dollars.toFixed(4)}`)).toBe(
      true,
    );
    expect(pairs[0].agent.tokens.dollars).toBeGreaterThan(0);
  });
});

describe("paced", () => {
  it("spaces an embedder's requests by the interval", async () => {
    vi.useFakeTimers();
    const embed = vi.fn(async (texts: string[]) => texts.map(() => [1]));
    const slow = paced({ model: "m", embed }, 1_000);
    const first = slow.embed(["a"], "query");
    const second = slow.embed(["b"], "query");
    await first;
    expect(embed).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1_000);
    await second;
    expect(embed).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });
});
