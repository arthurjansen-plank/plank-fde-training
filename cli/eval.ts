// Scores WorkBot's evals: the chat's golden cases under a version of the
// system prompt, the triage messages and the extraction documents.
//   npm run eval -- --prompt workbot/system@1 --runs 2
//   npm run eval -- --prompt workbot/system@2 --only refuse
//   npm run eval -- --task all --smoke --gate --record --report eval.md
// The version comes from the prompts table, so a new one can be scored while
// it has 0% of the traffic. Prints a Markdown row per chat case, then each
// task's mean. Exit code 1 on a forbidden phrase, or with --gate when a task
// fails the gate (src/lib/scoreboard.ts). The calls are in /admin/traces
// under "eval".

import { execFileSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import {
  answer,
  formatRow,
  formatTotals,
  type GoldenCase,
  HEADER,
  type Judgement,
  judge,
  type Row,
  triageScore,
} from "@/lib/eval";
import { scoreDocuments } from "@/lib/eval-documents";
import { chatSuite, extractSuite, triageSuite } from "@/lib/eval-suite";
import { triage } from "@/lib/intake";
import { promptAt, SYSTEM } from "@/lib/prompts";
import { EVAL_TASKS, type EvalTask } from "@/lib/route-eval";
import { modelFor } from "@/lib/routing";
import {
  formatReport,
  gate,
  lastRun,
  loadScoreboard,
  record,
  type Result,
  resultOf,
} from "@/lib/scoreboard";
import { withTrace } from "@/lib/tracing";

const DIM = "\x1b[2m";
const RESET = "\x1b[0m";
const CONCURRENCY = 4;
const TENANT = "eval";

// The cases --only asks for: all without it, else those of a kind or the one
// with an id. A blank value is refused: it would score every case, at full cost.
export function pickCases(cases: GoldenCase[], only?: string): GoldenCase[] {
  if (only === undefined) return cases;
  if (!only.trim()) {
    const kinds = [...new Set(cases.map((c) => c.kind))].join(", ");
    const ids = cases.map((c) => c.id).join(", ");
    throw new Error(
      `--only is empty. Give a kind (${kinds}) or an id (${ids}), or leave it out.`,
    );
  }
  const picked = cases.filter((c) => c.kind === only || c.id === only);
  if (picked.length === 0) {
    throw new Error(`No case has the id or the kind "${only}".`);
  }
  return picked;
}

// The tasks --task names: one of them, or all 3.
export function tasksOf(task: string): EvalTask[] {
  if (task === "all") return [...EVAL_TASKS];
  if ((EVAL_TASKS as string[]).includes(task)) return [task as EvalTask];
  throw new Error(`--task is ${EVAL_TASKS.join(", ")} or all.`);
}

type Options = {
  prompt: string;
  runs: number;
  only?: string;
  show: boolean;
  smoke: boolean;
};

// The chat: each case answered under the prompt version, then judged, `runs`
// times. A case's score is its mean over the runs; every violation is a hard
// failure.
async function runChat(options: Options): Promise<Result> {
  const suite = await chatSuite({ smoke: options.smoke });
  const cases = pickCases(
    suite.task === "chat" ? suite.cases : [],
    options.only,
  );
  const prompt = await promptAt(options.prompt);
  const chat = modelFor("chat");
  const judgeModel = modelFor("judge");

  const score = async (golden: GoldenCase): Promise<Judgement> => {
    const called: string[] = [];
    // No prompt version in the trace: /admin/traces compares the versions on
    // real visitors, and these calls would blur it.
    const reply = await withTrace({ tenant: TENANT, name: "answer" }, () =>
      answer(golden.question, {
        system: prompt.text,
        model: chat,
        onToolCall: (name) => called.push(name),
      }),
    );
    const judgement = await withTrace({ tenant: TENANT, name: "judge" }, () =>
      judge(golden, reply, judgeModel, called),
    );
    const said = options.show ? `\n${reply}\n→ ${judgement.reason}\n` : "";
    console.error(`${DIM}${golden.id}: ${judgement.score}${said}${RESET}`);
    return judgement;
  };

  const rows: Row[] = cases.map((golden) => ({ golden, runs: [] }));
  const jobs = rows.flatMap((row) =>
    Array.from({ length: options.runs }, (_, run) => ({ row, run })),
  );
  const worker = async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      job.row.runs[job.run] = await score(job.row.golden);
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  console.log(`\n${prompt.label}\n\n${HEADER}`);
  for (const row of rows) console.log(formatRow(row));
  console.log(`\n${formatTotals(rows)}`);
  const perCase = rows.map(
    (row) => row.runs.reduce((sum, r) => sum + r.score, 0) / row.runs.length,
  );
  const hard = rows.flatMap((row) =>
    row.runs.flatMap((r) =>
      r.violation ? [`${row.golden.id}: ${r.reason}`] : [],
    ),
  );
  return resultOf("chat", options.smoke, perCase, hard);
}

// Triage: half a point each for the team and the priority.
async function runTriage(options: Options): Promise<Result> {
  const suite = await triageSuite({ smoke: options.smoke });
  const cases = suite.task === "triage" ? suite.cases : [];
  const model = modelFor("triage");
  const scores = await Promise.all(
    cases.map((c) =>
      withTrace({ tenant: TENANT, name: "triage" }, () =>
        triage(c.message, model, { onCost: () => {} }),
      ).then((got) => triageScore(c, got)),
    ),
  );
  return resultOf("triage", options.smoke, scores, []);
}

// Extraction: each document's share of its labeled fields read right; one
// that fails to extract scores 0.
async function runExtract(options: Options): Promise<Result> {
  const suite = await extractSuite({ smoke: options.smoke });
  const docs = suite.task === "extract" ? suite.cases : [];
  const rows = await withTrace({ tenant: TENANT, name: "extract" }, () =>
    scoreDocuments(docs, modelFor("extract")),
  );
  const scores = rows.map((row) =>
    row.score.total ? row.score.right / row.score.total : 0,
  );
  return resultOf("extract", options.smoke, scores, []);
}

const RUNNERS = { chat: runChat, triage: runTriage, extract: runExtract };

async function main() {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      task: { type: "string", default: "chat" },
      prompt: { type: "string", default: `${SYSTEM}@1` },
      runs: { type: "string", default: "1" },
      only: { type: "string" },
      show: { type: "boolean", default: false },
      smoke: { type: "boolean", default: false },
      gate: { type: "boolean", default: false },
      record: { type: "boolean", default: false },
      report: { type: "string" },
    },
  });
  const runs = Number(values.runs);
  if (!Number.isInteger(runs) || runs < 1 || runs > 10) {
    throw new Error("--runs is a whole number from 1 to 10.");
  }
  const tasks = tasksOf(values.task);
  if (values.only !== undefined && !tasks.every((t) => t === "chat")) {
    throw new Error("--only picks chat cases: use it with --task chat.");
  }
  const options: Options = { ...values, runs };
  const started = Date.now();
  const board = await loadScoreboard();
  const commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], {
    encoding: "utf8",
  }).trim();

  const results: Result[] = [];
  for (const task of tasks) results.push(await RUNNERS[task](options));
  const gated = results.map((result) => ({
    result,
    verdict: gate(result, lastRun(board, result.task, result.smoke)),
  }));
  const report = formatReport(gated);
  console.log(`\n${report}`);
  if (values.report) await writeFile(values.report, `${report}\n`);
  if (values.record) {
    for (const result of results) await record(result, commit);
  }
  console.error(
    `${DIM}${((Date.now() - started) / 1000).toFixed(0)} s; the cost is in /admin/traces, under ${TENANT}${RESET}`,
  );
  const failed = values.gate
    ? gated.some(({ verdict }) => !verdict.pass)
    : results.some((result) => result.hardFailures.length > 0);
  // The database connection would keep the process alive.
  process.exit(failed ? 1 : 0);
}

// Only as a command: a test imports this file for pickCases and tasksOf.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
