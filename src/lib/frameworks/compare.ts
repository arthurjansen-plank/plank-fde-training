import { parseArgs } from "node:util";

import type { Framework, ResearchResult } from "@/lib/frameworks/researcher";
import { loadTopics } from "@/lib/frameworks/topics";

// What `npm run frameworks` reads and prints (cli/frameworks.ts runs the
// agents).

export const FRAMEWORKS = [
  "langgraph",
  "claude",
  "openai",
] as const satisfies readonly Framework[];

function oneOf<T extends string>(
  flag: string,
  value: string,
  valid: readonly T[],
): T {
  const found = valid.find((v) => v === value);
  if (found === undefined) {
    throw new Error(
      `${flag} must be one of ${valid.join(", ")}, got "${value}".`,
    );
  }
  return found;
}

export type FrameworkArgs = {
  only?: Framework;
  topic?: string;
  thread?: string;
  // Saved with the run, to say what changed.
  note?: string;
  // Compare the latest saved run with this day's last run (YYYY-MM-DD).
  vs?: string;
  // Print the last `days` days, one row per day per framework.
  days?: number;
};

// A flag left out means every framework, every topic or a new thread.
// `--vs` and `--days` only read the history: they run nothing.
export async function parseFrameworkArgs(
  argv: string[],
): Promise<FrameworkArgs> {
  const { values } = parseArgs({
    args: argv,
    options: {
      only: { type: "string" },
      topic: { type: "string" },
      thread: { type: "string" },
      note: { type: "string" },
      vs: { type: "string" },
      days: { type: "string" },
    },
  });
  if (values.note !== undefined && !values.note.trim()) {
    throw new Error("--note is empty: say what changed, or leave it out.");
  }
  if (
    values.vs !== undefined &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(values.vs) ||
      Number.isNaN(Date.parse(values.vs)))
  ) {
    throw new Error(`--vs is a day, YYYY-MM-DD, got "${values.vs}".`);
  }
  const days = values.days === undefined ? undefined : Number(values.days);
  if (
    days !== undefined &&
    (!Number.isInteger(days) || days < 1 || days > 90)
  ) {
    throw new Error("--days is a whole number from 1 to 90.");
  }
  // A LangGraph thread holds one topic.
  if (values.thread !== undefined && values.topic === undefined) {
    throw new Error("--thread needs --topic: a thread holds one topic.");
  }
  const ids = (await loadTopics()).map((t) => t.id);
  return {
    only:
      values.only === undefined
        ? undefined
        : oneOf("--only", values.only, FRAMEWORKS),
    topic:
      values.topic === undefined
        ? undefined
        : oneOf("--topic", values.topic, ids),
    thread: values.thread,
    note: values.note?.trim(),
    vs: values.vs,
    days,
  };
}

// The Claude Agent SDK can end on an error, such as a refused API key, and
// return an empty report instead of throwing: that run failed.
export function checkRun({ report }: ResearchResult): void {
  if (!report) throw new Error("The run ended without a report.");
}

// The columns: framework, topic, seconds, tool calls, tokens in, tokens out,
// dollars, findings.
export function formatRunRow(result: ResearchResult): string {
  const { framework, topic, ms, toolCalls, usage, dollars, findings } = result;
  return `| ${[
    framework,
    topic,
    (ms / 1000).toFixed(1),
    toolCalls,
    usage.inputTokens,
    usage.outputTokens,
    `$${dollars.toFixed(4)}`,
    findings.length,
  ].join(" | ")} |`;
}

export type FrameworkTotals = {
  framework: Framework;
  runs: number;
  ms: number;
  toolCalls: number;
  inputTokens: number;
  outputTokens: number;
  dollars: number;
  findings: number;
};

// One sum per framework, in the order each first ran.
export function totalsByFramework(
  results: ResearchResult[],
): FrameworkTotals[] {
  const totals = new Map<Framework, FrameworkTotals>();
  for (const r of results) {
    const sum = totals.get(r.framework) ?? {
      framework: r.framework,
      runs: 0,
      ms: 0,
      toolCalls: 0,
      inputTokens: 0,
      outputTokens: 0,
      dollars: 0,
      findings: 0,
    };
    sum.runs += 1;
    sum.ms += r.ms;
    sum.toolCalls += r.toolCalls;
    sum.inputTokens += r.usage.inputTokens;
    sum.outputTokens += r.usage.outputTokens;
    sum.dollars += r.dollars;
    sum.findings += r.findings.length;
    totals.set(r.framework, sum);
  }
  return [...totals.values()];
}

// `topic` is the topic's id here, not its question.
export function reportPath({ framework, topic }: ResearchResult): string {
  return `.data/frameworks/${framework}-${topic}.md`;
}
