import { describe, expect, it } from "vitest";

import {
  checkRun,
  formatRunRow,
  parseFrameworkArgs,
  reportPath,
  totalsByFramework,
} from "@/lib/frameworks/compare";
import type { Framework, ResearchResult } from "@/lib/frameworks/researcher";
import { loadTopics } from "@/lib/frameworks/topics";

const result = (framework: Framework, topic: string): ResearchResult => ({
  framework,
  topic,
  report: "Refunds take 5 days.",
  findings: [
    { text: "a", source: "x" },
    { text: "b", source: "y" },
  ],
  toolCalls: 7,
  usage: { inputTokens: 1200, outputTokens: 340 },
  dollars: 0.00291,
  ms: 12_340,
});

describe("formatRunRow", () => {
  it("prints one row per run with its time, tool calls, tokens, dollars and findings", () => {
    expect(formatRunRow(result("langgraph", "refunds"))).toBe(
      "| langgraph | refunds | 12.3 | 7 | 1200 | 340 | $0.0029 | 2 |",
    );
  });
});

describe("checkRun", () => {
  it("fails a run that ended without a report", () => {
    const run = result("claude", "refunds");

    expect(() => checkRun(run)).not.toThrow();
    expect(() => checkRun({ ...run, report: "" })).toThrow("without a report");
  });
});

describe("totalsByFramework", () => {
  it("sums each framework's runs", () => {
    const totals = totalsByFramework([
      result("langgraph", "a"),
      result("claude", "a"),
      result("langgraph", "b"),
      result("claude", "b"),
    ]);

    const sums = {
      runs: 2,
      ms: 24_680,
      toolCalls: 14,
      inputTokens: 2400,
      outputTokens: 680,
      dollars: 0.00582,
      findings: 4,
    };
    expect(totals).toEqual([
      { framework: "langgraph", ...sums },
      { framework: "claude", ...sums },
    ]);
  });
});

describe("parseFrameworkArgs", () => {
  it("reads the framework, topic and thread", async () => {
    const [topic] = await loadTopics();

    await expect(
      parseFrameworkArgs([
        "--only",
        "claude",
        "--topic",
        topic.id,
        "--thread",
        "t1",
      ]),
    ).resolves.toEqual({ only: "claude", topic: topic.id, thread: "t1" });
  });

  it("refuses a thread without a topic", async () => {
    await expect(parseFrameworkArgs(["--thread", "t1"])).rejects.toThrow(
      "--thread needs --topic",
    );
  });

  it("refuses an unknown framework or topic", async () => {
    await expect(parseFrameworkArgs(["--only", "gpt"])).rejects.toThrow(
      "langgraph, claude, openai",
    );

    const ids = (await loadTopics()).map((t) => t.id).join(", ");
    await expect(parseFrameworkArgs(["--topic", "weather"])).rejects.toThrow(
      ids,
    );
  });
});

describe("reportPath", () => {
  it("puts the report under .data/frameworks/", () => {
    expect(reportPath(result("openai", "refunds"))).toBe(
      ".data/frameworks/openai-refunds.md",
    );
  });
});
