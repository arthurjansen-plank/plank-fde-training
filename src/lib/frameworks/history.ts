import { appendFile, readFile } from "node:fs/promises";

import { z } from "zod";

import { FRAMEWORKS } from "@/lib/frameworks/compare";
import type { Framework, ResearchResult } from "@/lib/frameworks/researcher";

// Every `npm run frameworks` run, kept in a committed file so a change can be
// checked against an earlier run: one JSON line per framework and topic, with
// the run's start time, commit and note. `--vs` and `--days` only read it.

export const HISTORY_FILE = "docs/frameworks-history.jsonl";

export const HistoryLine = z.object({
  // When the run started, as an ISO time: every line of one run shares it.
  date: z.iso.datetime(),
  commit: z.string().min(1),
  note: z.string().nullable(),
  framework: z.enum(FRAMEWORKS),
  topic: z.string().min(1),
  seconds: z.number().nonnegative(),
  toolCalls: z.number().int().nonnegative(),
  tokensIn: z.number().int().nonnegative(),
  tokensOut: z.number().int().nonnegative(),
  dollars: z.number().nonnegative(),
  findings: z.number().int().nonnegative(),
  // A run that spent tokens but ended without a report.
  failed: z.boolean(),
});
export type HistoryLine = z.infer<typeof HistoryLine>;

export function historyLine(
  result: ResearchResult,
  meta: { date: string; commit: string; note?: string; failed?: boolean },
): HistoryLine {
  return HistoryLine.parse({
    date: meta.date,
    commit: meta.commit,
    note: meta.note ?? null,
    framework: result.framework,
    topic: result.topic,
    seconds: Math.round(result.ms / 100) / 10,
    toolCalls: result.toolCalls,
    tokensIn: result.usage.inputTokens,
    tokensOut: result.usage.outputTokens,
    dollars: result.dollars,
    findings: result.findings.length,
    failed: meta.failed ?? false,
  });
}

// The lines of a history file, oldest first. A line that doesn't parse is
// skipped and named, so one bad edit never hides the rest.
export function parseHistory(
  text: string,
  warn: (message: string) => void = console.warn,
): HistoryLine[] {
  const lines: HistoryLine[] = [];
  text.split("\n").forEach((raw, index) => {
    if (!raw.trim()) return;
    try {
      lines.push(HistoryLine.parse(JSON.parse(raw)));
    } catch {
      warn(`Skipped line ${index + 1} of the history: it doesn't parse.`);
    }
  });
  return lines;
}

export async function readHistory(
  file = HISTORY_FILE,
  warn?: (message: string) => void,
): Promise<HistoryLine[]> {
  try {
    return parseHistory(await readFile(file, "utf8"), warn);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

export async function appendHistory(lines: HistoryLine[], file = HISTORY_FILE) {
  if (lines.length === 0) return;
  await appendFile(file, lines.map((l) => `${JSON.stringify(l)}\n`).join(""));
}

// --- comparing runs ----------------------------------------------------------

// The runs in a history, oldest first: the lines that share a start time.
export function runsOf(history: HistoryLine[]): HistoryLine[][] {
  const runs = new Map<string, HistoryLine[]>();
  for (const line of history) {
    runs.set(line.date, [...(runs.get(line.date) ?? []), line]);
  }
  return [...runs.values()].sort((a, b) => a[0].date.localeCompare(b[0].date));
}

const dayOf = (line: HistoryLine) => line.date.slice(0, 10);

// Each framework's lines from its last run in `runs`: a run of one framework
// (--only) doesn't hide the others' latest numbers.
export function latestPerFramework(runs: HistoryLine[][]): HistoryLine[] {
  const latest = new Map<Framework, HistoryLine[]>();
  for (const run of runs) {
    for (const framework of FRAMEWORKS) {
      const mine = run.filter((l) => l.framework === framework);
      if (mine.length) latest.set(framework, mine);
    }
  }
  return FRAMEWORKS.flatMap((f) => latest.get(f) ?? []);
}

// What to compare with: each framework's last run before `before` (an ISO
// time), on `vs`'s day (YYYY-MM-DD) when given. Undefined when there is none;
// a day with no earlier run is refused, naming the days that have one.
export function pastRun(
  history: HistoryLine[],
  { vs, before }: { vs?: string; before?: string },
): HistoryLine[] | undefined {
  const earlier = runsOf(history).filter(
    (run) => before === undefined || run[0].date < before,
  );
  if (vs !== undefined) {
    const that = earlier.filter((run) => dayOf(run[0]) === vs);
    if (that.length === 0) {
      const days = [...new Set(earlier.map((run) => dayOf(run[0])))];
      throw new Error(
        `No earlier run on ${vs}. ${days.length ? `Days with one: ${days.join(", ")}.` : "There is no earlier run."}`,
      );
    }
    return latestPerFramework(that);
  }
  return earlier.length ? latestPerFramework(earlier) : undefined;
}

export const METRICS = [
  "seconds",
  "toolCalls",
  "tokensIn",
  "tokensOut",
  "dollars",
  "findings",
] as const;
export type Metric = (typeof METRICS)[number];
export type Totals = { runs: number } & Record<Metric, number>;

// One sum per framework.
export function totalsOf(lines: HistoryLine[]): Map<Framework, Totals> {
  const totals = new Map<Framework, Totals>();
  for (const line of lines) {
    const sum = totals.get(line.framework) ?? {
      runs: 0,
      seconds: 0,
      toolCalls: 0,
      tokensIn: 0,
      tokensOut: 0,
      dollars: 0,
      findings: 0,
    };
    sum.runs += 1;
    for (const metric of METRICS) sum[metric] += line[metric];
    totals.set(line.framework, sum);
  }
  return totals;
}

export type Change = {
  framework: Framework;
  now?: Totals;
  before?: Totals;
  // The change in each metric, as a share of the earlier value; null when
  // either side is missing or the earlier value is 0.
  delta: Record<Metric, number | null>;
};

export function compareRuns(
  current: HistoryLine[],
  past: HistoryLine[],
): Change[] {
  const now = totalsOf(current);
  const before = totalsOf(past);
  return FRAMEWORKS.filter((f) => now.has(f) || before.has(f)).map(
    (framework) => {
      const a = now.get(framework);
      const b = before.get(framework);
      const delta = Object.fromEntries(
        METRICS.map((m) => [
          m,
          a && b && b[m] !== 0 ? (a[m] - b[m]) / b[m] : null,
        ]),
      ) as Record<Metric, number | null>;
      return { framework, now: a, before: b, delta };
    },
  );
}

const shown: Record<Metric, (n: number) => string> = {
  seconds: (n) => n.toFixed(1),
  toolCalls: String,
  tokensIn: (n) => n.toLocaleString("en"),
  tokensOut: (n) => n.toLocaleString("en"),
  dollars: (n) => `$${n.toFixed(4)}`,
  findings: String,
};

const arrow = (delta: number | null) =>
  delta === null
    ? ""
    : ` ${delta > 0 ? "↑" : delta < 0 ? "↓" : "="} ${Math.abs(Math.round(delta * 100))}%`;

// The totals of a run per framework, each with its change against `label`.
export function formatComparison(changes: Change[], label: string): string {
  const head = `| framework | runs | seconds | tool calls | tokens in | tokens out | dollars | findings |`;
  const rows = changes.map(({ framework, now, delta }) =>
    now
      ? `| ${framework} | ${now.runs} | ${METRICS.map((m) => `${shown[m](now[m])}${arrow(delta[m])}`).join(" | ")} |`
      : `| ${framework} | 0 | — | — | — | — | — | — |`,
  );
  return [
    `Against ${label}`,
    "",
    head,
    "| --- | --: | --: | --: | --: | --: | --: | --: |",
    ...rows,
  ].join("\n");
}

// --- the trend ---------------------------------------------------------------

export type DayRow = { day: string; framework: Framework; totals: Totals };

// Each framework's last run on each of the last `days` days up to `today`
// (YYYY-MM-DD), totaled, oldest day first.
export function trendByDay(
  history: HistoryLine[],
  days: number,
  today: string,
): DayRow[] {
  const from = new Date(`${today}T00:00:00.000Z`);
  from.setUTCDate(from.getUTCDate() - (days - 1));
  const first = from.toISOString().slice(0, 10);
  const byDay = new Map<string, HistoryLine[][]>();
  for (const run of runsOf(history)) {
    const day = dayOf(run[0]);
    if (day >= first && day <= today)
      byDay.set(day, [...(byDay.get(day) ?? []), run]);
  }
  return [...byDay.entries()].flatMap(([day, runs]) =>
    [...totalsOf(latestPerFramework(runs)).entries()].map(
      ([framework, totals]) => ({ day, framework, totals }),
    ),
  );
}

export function formatTrend(rows: DayRow[]): string {
  if (rows.length === 0) return "No run in those days.";
  return [
    "| day | framework | runs | seconds | tool calls | tokens in | tokens out | dollars | findings |",
    "| --- | --- | --: | --: | --: | --: | --: | --: | --: |",
    ...rows.map(
      ({ day, framework, totals }) =>
        `| ${day} | ${framework} | ${totals.runs} | ${METRICS.map((m) => shown[m](totals[m])).join(" | ")} |`,
    ),
  ].join("\n");
}
