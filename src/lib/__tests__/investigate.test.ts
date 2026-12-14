import { describe, expect, it } from "vitest";

import {
  DONE_TOOL,
  type Finding,
  INVESTIGATE_SYSTEM,
  investigate,
  investigationTools,
  partialReport,
} from "@/lib/investigate";
import { mockAgentModel } from "@/test/mock-model";

const QUESTION = "Can a support agent approve a $250 refund alone?";

const REPORT =
  "No. Support agents can refund up to US$200 per order alone (refunds); a US$250 refund needs a support team lead (refunds).";

// The path a good run takes: search, read, save, report.
const FULL_PATH = [
  {
    say: "I'll search the knowledge base for refund limits.",
    calls: [{ tool: "search_knowledge_base", input: { query: QUESTION } }],
  },
  {
    say: "The refunds policy matches; I'll read it.",
    calls: [{ tool: "read_policy", input: { slug: "refunds" } }],
  },
  {
    say: "I'll save the limit.",
    calls: [
      {
        tool: "save_finding",
        input: {
          text: "Support agents can refund up to US$200 per order without approval.",
          source: "refunds",
        },
      },
    ],
  },
  { calls: [{ tool: DONE_TOOL, input: { report: REPORT } }] },
];

describe("investigate", () => {
  it("searches, reads, saves a finding and writes the report", async () => {
    const model = mockAgentModel(...FULL_PATH);
    const tools: string[] = [];
    const result = await investigate({
      question: QUESTION,
      model,
      on: { tool: (c) => tools.push(c.name) },
    });

    expect(result.report).toBe(REPORT);
    expect(result.run.stopped).toBe("answered");
    expect(tools).toEqual([
      "search_knowledge_base",
      "read_policy",
      "save_finding",
      DONE_TOOL,
    ]);
    expect(result.findings).toEqual([
      {
        text: "Support agents can refund up to US$200 per order without approval.",
        source: "refunds",
      },
    ]);
    // The search found the refunds policy and the read returned its body.
    expect(result.run.calls[0].result).toMatch(/^refunds: Refunds/);
    expect(result.run.calls[1].result).toContain("**US$200** per order");
    expect(model.doGenerateCalls[0].prompt[0]).toMatchObject({
      role: "system",
      content: INVESTIGATE_SYSTEM,
    });
  });

  it("returns the findings so far when a limit cuts the run short", async () => {
    const model = mockAgentModel(...FULL_PATH);
    const result = await investigate({
      question: QUESTION,
      model,
      limits: { steps: 3 },
    });
    expect(result.run.stopped).toBe("steps");
    expect(result.report).toBe(
      "The investigation stopped (steps) before a report was written.\n\n" +
        "Findings so far:\n" +
        "- Support agents can refund up to US$200 per order without approval. (refunds)",
    );
  });

  it("says so when it stopped before finding anything", () => {
    expect(partialReport("time", [])).toBe(
      "The investigation stopped (time) before a report was written.\n\nNo findings were saved.",
    );
  });
});

describe("investigationTools", () => {
  const names = (key?: string) =>
    investigationTools({ findings: [], braveSearchKey: key }).map(
      (t) => t.name,
    );

  it("offers the web tools only with a Brave key", () => {
    expect(names()).toEqual([
      "search_knowledge_base",
      "read_policy",
      "save_finding",
      DONE_TOOL,
    ]);
    expect(names("key")).toEqual([
      "search_knowledge_base",
      "read_policy",
      "save_finding",
      DONE_TOOL,
      "web_search",
      "read_url",
    ]);
  });

  it("says so when no policy matches, and names the policies for a bad slug", async () => {
    const [search, read] = investigationTools({ findings: [] });
    expect(await search.run({ query: "quantum chromodynamics" })).toMatch(
      /No policy matches/,
    );
    await expect(read.run({ slug: "nope" })).rejects.toThrow(
      /no policy "nope".*refunds/,
    );
  });

  it("saves each finding into the run's list", async () => {
    const findings: Finding[] = [];
    const save = investigationTools({ findings }).find(
      (t) => t.name === "save_finding",
    )!;
    expect(await save.run({ text: "A fact.", source: "travel" })).toBe(
      "Saved finding 1.",
    );
    expect(findings).toEqual([{ text: "A fact.", source: "travel" }]);
  });

  it("tells the model the order of work and forbids guesses", () => {
    expect(INVESTIGATE_SYSTEM).toMatch(/Fieldstone Supply/);
    expect(INVESTIGATE_SYSTEM).toMatch(/knowledge base first/);
    expect(INVESTIGATE_SYSTEM).toMatch(/one plain sentence/);
    expect(INVESTIGATE_SYSTEM).toMatch(/Never guess/);
  });
});
