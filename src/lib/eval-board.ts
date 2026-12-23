import { readFile } from "node:fs/promises";

import { io } from "next/cache";
import { z } from "zod";

import { query } from "@/lib/db";
import { EVAL_TASKS, type EvalTask } from "@/lib/route-eval";
import type { ScoreboardEntry } from "@/lib/scoreboard";

// What /admin/evals shows: a card per task from the scoreboard, the fleet's
// numbers, the frameworks' totals and the model calls that failed today.
// Numbers only, never a trace's text.

export const FLEET_FILE = "content/eval/fleet.json";
export const SPARK_RUNS = 10;

export type Card = {
  task: EvalTask;
  // The task's last full run, and its first one.
  last?: ScoreboardEntry;
  baseline?: ScoreboardEntry;
  // The means of its last 10 runs, oldest first.
  means: number[];
};

// A card per task, in EVAL_TASKS order. Entries are oldest first.
// The runs oldest first, by their time, whatever order the file has.
export const byTime = (entries: ScoreboardEntry[]) =>
  [...entries].sort((a, b) => a.at.localeCompare(b.at));

export function boardOf(entries: ScoreboardEntry[]): Card[] {
  const sorted = byTime(entries);
  return EVAL_TASKS.map((task) => {
    const runs = sorted.filter((e) => e.task === task);
    const full = runs.filter((e) => !e.smoke);
    return {
      task,
      last: full.at(-1),
      baseline: full[0],
      means: runs.slice(-SPARK_RUNS).map((e) => e.mean),
    };
  });
}

const Fleet = z.object({
  at: z.string(),
  merged: z.number(),
  perHour: z.number(),
  reverts: z.number(),
  briefToMerge: z.object({ median: z.number(), p90: z.number() }),
  startToMerge: z.object({ median: z.number(), p90: z.number() }),
});
export type Fleet = z.infer<typeof Fleet>;

// The fleet's numbers, or null when `report --json` hasn't written them yet.
export async function loadFleet(file = FLEET_FILE): Promise<Fleet | null> {
  let text: string;
  try {
    text = await readFile(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
  // A malformed or older file shows as "no numbers", never a broken page.
  try {
    const parsed = Fleet.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export type FrameworkRow = {
  framework: string;
  runs: string;
  tokensIn: string;
  dollars: string;
  findings: string;
};

// The rows of the table whose header starts `| Framework | Runs |`.
export function frameworkTotals(markdown: string): FrameworkRow[] {
  const lines = markdown.split("\n");
  const start = lines.findIndex((line) =>
    line.startsWith("| Framework | Runs |"),
  );
  if (start < 0) return [];
  const header = lines[start]
    .split("|")
    .slice(1, -1)
    .map((cell) => cell.trim());
  const col = (name: string) => header.indexOf(name);
  const rows: FrameworkRow[] = [];
  for (const line of lines.slice(start + 2)) {
    if (!line.startsWith("|")) break;
    const cells = line
      .split("|")
      .slice(1, -1)
      .map((cell) => cell.trim());
    rows.push({
      framework: cells[col("Framework")],
      runs: cells[col("Runs")],
      tokensIn: cells[col("Tokens in")],
      dollars: cells[col("Dollars")],
      findings: cells[col("Findings")],
    });
  }
  return rows;
}

const FailedCall = z.object({
  name: z.string(),
  model: z.string(),
  count: z.number(),
});
export type FailedCall = z.infer<typeof FailedCall>;

// The calls that failed in the last `hours`, by name and model: the ones a
// fallback had to cover.
export async function failedCalls(hours: number): Promise<FailedCall[]> {
  await io();
  const since = new Date(Date.now() - hours * 3_600_000).toISOString();
  const rows = await query(
    `SELECT name, model, count(*)::int AS count
     FROM traces WHERE at > $1 AND ok = $2
     GROUP BY name, model ORDER BY count DESC, name, model`,
    [since, false],
  );
  return z.array(FailedCall).parse(rows);
}
