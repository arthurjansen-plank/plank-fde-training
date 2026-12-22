import { appendFile, readFile } from "node:fs/promises";

import { z } from "zod";

import { detectable, stats } from "@/lib/eval";
import { EVAL_TASKS, type EvalTask } from "@/lib/route-eval";

// The merge gate and its history. `npm run eval -- --gate` fails a run with a
// hard failure or a mean under FLOOR, and warns when it is below the last
// recorded run by more than the noise; `--record` appends the run to
// SCOREBOARD_FILE, one JSON line each, which /admin/evals reads.

export const SCOREBOARD_FILE = "content/eval/scoreboard.jsonl";

// The lowest mean a pull request may merge with.
export const FLOOR = 0.7;

// One task's run: the mean of its cases' scores, the 95% margin around it,
// the smallest change that isn't noise at this size, and the hard failures
// (a forbidden phrase, an empty reply, a tool never called), each named.
export type Result = {
  task: EvalTask;
  smoke: boolean;
  mean: number;
  margin: number;
  detectable: number;
  cases: number;
  hardFailures: string[];
};

export function resultOf(
  task: EvalTask,
  smoke: boolean,
  scores: number[],
  hardFailures: string[],
): Result {
  const { mean, spread, stderr } = stats(scores);
  return {
    task,
    smoke,
    mean,
    margin: 1.96 * stderr,
    detectable: detectable(spread, scores.length),
    cases: scores.length,
    hardFailures,
  };
}

export const ScoreboardEntry = z.object({
  at: z.iso.datetime(),
  commit: z.string().min(1),
  task: z.enum(EVAL_TASKS as [EvalTask, ...EvalTask[]]),
  smoke: z.boolean(),
  mean: z.number().min(0).max(1),
  margin: z.number().min(0),
  cases: z.number().int().positive(),
});
export type ScoreboardEntry = z.infer<typeof ScoreboardEntry>;

// Every recorded run, oldest first; none when the file doesn't exist yet.
export async function loadScoreboard(
  file = SCOREBOARD_FILE,
): Promise<ScoreboardEntry[]> {
  let text: string;
  try {
    text = await readFile(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
  return text
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => ScoreboardEntry.parse(JSON.parse(line)));
}

export async function record(
  result: Result,
  commit: string,
  file = SCOREBOARD_FILE,
  at = new Date(),
) {
  const entry = ScoreboardEntry.parse({
    at: at.toISOString(),
    commit,
    task: result.task,
    smoke: result.smoke,
    mean: result.mean,
    margin: result.margin,
    cases: result.cases,
  });
  await appendFile(file, `${JSON.stringify(entry)}\n`);
}

// The last run of the same task on the same cases (the smoke subset or all).
export const lastRun = (
  entries: ScoreboardEntry[],
  task: EvalTask,
  smoke: boolean,
) => entries.findLast((e) => e.task === task && e.smoke === smoke);

export type Verdict = { pass: boolean; failures: string[]; warnings: string[] };

export function gate(result: Result, last?: ScoreboardEntry): Verdict {
  const failures = result.hardFailures.map((f) => `Hard failure: ${f}`);
  if (result.mean < FLOOR) {
    failures.push(
      `The mean ${result.mean.toFixed(2)} is under ${FLOOR.toFixed(2)}.`,
    );
  }
  const warnings: string[] = [];
  if (last && last.mean - result.mean > result.detectable) {
    warnings.push(
      `${result.mean.toFixed(2)} is below the last run's ${last.mean.toFixed(2)} (${last.commit}) by more than the noise, ${result.detectable.toFixed(2)}.`,
    );
  }
  return { pass: failures.length === 0, failures, warnings };
}

// The pull request comment: a row per task, the reasons, then the verdict on
// the last line, alone, so CI and people read it the same way.
export function formatReport(
  runs: { result: Result; verdict: Verdict }[],
): string {
  const rows = runs.map(
    ({ result: r, verdict: v }) =>
      `| ${r.task} | ${r.cases} | ${r.mean.toFixed(2)} ± ${r.margin.toFixed(2)} | ${r.detectable.toFixed(2)} | ${v.pass ? "pass" : "fail"} |`,
  );
  const notes = runs.flatMap(({ result, verdict }) =>
    [...verdict.failures, ...verdict.warnings].map(
      (note) => `- ${result.task}: ${note}`,
    ),
  );
  const pass = runs.every((run) => run.verdict.pass);
  const subset = runs.every((run) => run.result.smoke)
    ? "smoke subset"
    : "all cases";
  return [
    `### Evals (${subset}, gate at ${FLOOR.toFixed(2)})`,
    "",
    "| Task | Cases | Mean ± 95% | Noise | Gate |",
    "| --- | --: | --: | --: | --- |",
    ...rows,
    ...(notes.length ? ["", ...notes] : []),
    "",
    pass ? "**PASS**" : "**FAIL**",
  ].join("\n");
}
