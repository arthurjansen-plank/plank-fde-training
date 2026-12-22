// Measures the routes: each of 3 evals on both sizes of each provider, for
// `npm run routes`. A cell is a score (the mean of the runs, 0 to 1), its
// noise (the spread of the runs), the cost per case and the p95 time, both
// read back from the traces under the `routes` tenant.

import type { LanguageModel } from "ai";

import { config } from "@/lib/config";
import {
  answer,
  type GoldenCase,
  type IntakeCase,
  judge,
  stats,
  triageScore,
} from "@/lib/eval";
import { scoreDocuments, type ScoreOptions } from "@/lib/eval-documents";
import type { ExpectedDocument } from "@/lib/extract-eval";
import { triage } from "@/lib/intake";
import { idOf, type Provider, type Route, type Task } from "@/lib/routing";
import { spend, withTrace } from "@/lib/tracing";

export const TENANT = "routes";

// The task each eval measures: the row of the routing table it informs.
export const EVALS = {
  chat: "the 30 golden questions, graded by the judge",
  triage: "the 30 labeled messages: team and priority",
  extract: "the 30 labeled documents: fields right",
} as const satisfies Partial<Record<Task, string>>;
export type EvalTask = keyof typeof EVALS;
export const EVAL_TASKS = Object.keys(EVALS) as EvalTask[];

// One run of an eval with a model: the share it got right, 0 to 1, and how
// many cases it had.
export type Run = (model: LanguageModel) => Promise<{
  score: number;
  cases: number;
}>;

const mean = (values: number[]) =>
  values.reduce((sum, v) => sum + v, 0) / values.length;

// Runs `jobs` `concurrency` at a time, keeping their order.
async function pool<T>(
  jobs: (() => Promise<T>)[],
  concurrency: number,
): Promise<T[]> {
  const results: T[] = new Array(jobs.length);
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const index = next++;
      results[index] = await jobs[index]();
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));
  return results;
}

// The chat: each golden question answered with the chat's tools under the
// system prompt, then graded. The judge stays the same model for every route
// and is traced under its own name, so its cost isn't the route's.
export function chatRun(
  cases: GoldenCase[],
  system: string,
  judgeModel: LanguageModel,
): Run {
  return async (model) => {
    const scores = await pool(
      cases.map((golden) => async () => {
        const reply = await answer(golden.question, { system, model });
        const graded = await withTrace({ tenant: TENANT, name: "judge" }, () =>
          judge(golden, reply, judgeModel),
        );
        return graded.score;
      }),
      4,
    );
    return { score: mean(scores), cases: cases.length };
  };
}

// Triage: each message's team and priority, half a point each.
export function triageRun(cases: IntakeCase[]): Run {
  return async (model) => {
    const scores = await pool(
      cases.map((c) => async () => {
        const got = await triage(c.message, model, { onCost: () => {} });
        return triageScore(c, got);
      }),
      4,
    );
    return { score: mean(scores), cases: cases.length };
  };
}

// Extraction: the share of the documents' labeled fields read right.
export function extractRun(
  docs: ExpectedDocument[],
  options: Pick<ScoreOptions, "launch"> = {},
): Run {
  return async (model) => {
    const rows = await scoreDocuments(docs, model, options);
    const right = rows.reduce((sum, row) => sum + row.score.right, 0);
    const total = rows.reduce((sum, row) => sum + row.score.total, 0);
    return { score: total ? right / total : 0, cases: docs.length };
  };
}

export type Measured = {
  mean: number;
  spread: number;
  dollarsPerCase: number;
  p95: number | null;
};

export type Cell = {
  task: EvalTask;
  route: Route;
  result: Measured | "no key" | { error: string };
};

// The name a cell's calls carry in the traces: its task and route.
export const traceName = (task: EvalTask, route: Route) => `${task} ${route}`;

// A route is measured only when its provider has a key. Claude also signs in
// with `ant auth login`, so only OpenAI can be missing one.
export function hasKey(provider: Provider): boolean {
  return provider === "openai" ? Boolean(config.ai.openaiKey) : true;
}

// One cell: `runs` runs of the eval under the cell's trace name, then its
// bill from the traces. A failure becomes the cell's error, so one route
// can't stop the table.
export async function measure(
  task: EvalTask,
  route: Route,
  run: Run,
  model: () => LanguageModel,
  runs: number,
): Promise<Cell> {
  const provider = route.split("/")[0] as Provider;
  if (!hasKey(provider)) return { task, route, result: "no key" };
  const since = new Date();
  const name = traceName(task, route);
  try {
    const scores: number[] = [];
    let cases = 0;
    for (let i = 0; i < runs; i++) {
      const done = await withTrace({ tenant: TENANT, name }, () =>
        run(model()),
      );
      scores.push(done.score);
      cases += done.cases;
    }
    const bill = await spend({ tenant: TENANT, name }, since);
    const { mean: m, spread } = stats(scores);
    return {
      task,
      route,
      result: {
        mean: m,
        spread,
        dollarsPerCase: cases ? bill.dollars / cases : 0,
        p95: bill.p95,
      },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { task, route, result: { error: message.split("\n")[0] } };
  }
}

// --- the table ---------------------------------------------------------------

export const HEADER = [
  "| Task | Route | Model | Score | ± | $/case | p95 |",
  "| --- | --- | --- | --: | --: | --: | --: |",
].join("\n");

const seconds = (ms: number | null) =>
  ms === null ? "—" : `${(ms / 1000).toFixed(1)} s`;

export function formatCell({ task, route, result }: Cell): string {
  const start = `| ${task} | ${route} | ${idOf(route)} |`;
  if (result === "no key") return `${start} no key | | | |`;
  if ("error" in result) {
    return `${start} error: ${result.error.replace(/\|/g, "\\|")} | | | |`;
  }
  return `${start} ${result.mean.toFixed(2)} | ${result.spread.toFixed(2)} | $${result.dollarsPerCase.toFixed(4)} | ${seconds(result.p95)} |`;
}
