import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it, vi } from "vitest";

import { parseFrameworkArgs } from "@/lib/frameworks/compare";
import {
  appendHistory,
  compareRuns,
  formatComparison,
  formatTrend,
  historyLine,
  type HistoryLine,
  parseHistory,
  pastRun,
  readHistory,
  trendByDay,
} from "@/lib/frameworks/history";
import type { Framework, ResearchResult } from "@/lib/frameworks/researcher";

const result = (
  framework: Framework,
  topic: string,
  over: Partial<ResearchResult> = {},
): ResearchResult => ({
  framework,
  topic,
  report: "Refunds take 5 days.",
  findings: [
    { text: "a", source: "x" },
    { text: "b", source: "y" },
  ],
  toolCalls: 8,
  usage: { inputTokens: 1000, outputTokens: 200 },
  dollars: 0.002,
  ms: 10_040,
  ...over,
});

const line = (
  date: string,
  framework: Framework,
  topic: string,
  over: Partial<ResearchResult> = {},
): HistoryLine =>
  historyLine(result(framework, topic, over), { date, commit: "abc1234" });

const DAY1 = "2026-12-21T10:00:00.000Z";
const DAY2 = "2026-12-22T09:00:00.000Z";
const DAY2_LATER = "2026-12-22T15:00:00.000Z";

describe("historyLine", () => {
  it("keeps the date, commit, note and the table's 6 numbers", () => {
    expect(
      historyLine(result("claude", "vpn"), {
        date: DAY1,
        commit: "abc1234",
        note: "cache on",
      }),
    ).toEqual({
      date: DAY1,
      commit: "abc1234",
      note: "cache on",
      framework: "claude",
      topic: "vpn",
      seconds: 10,
      toolCalls: 8,
      tokensIn: 1000,
      tokensOut: 200,
      dollars: 0.002,
      findings: 2,
      failed: false,
    });
  });

  it("saves a failed run, marked failed", () => {
    const failed = historyLine(result("claude", "vpn", { report: "" }), {
      date: DAY1,
      commit: "abc1234",
      failed: true,
    });
    expect(failed).toMatchObject({ failed: true, note: null });
  });
});

describe("the history file", () => {
  it("skips a broken line with a warning and keeps the rest", () => {
    const warn = vi.fn();
    const good = JSON.stringify(line(DAY1, "claude", "vpn"));
    const lines = parseHistory(`${good}\n{ broken\n${good}\n`, warn);
    expect(lines).toHaveLength(2);
    expect(warn).toHaveBeenCalledWith(
      "Skipped line 2 of the history: it doesn't parse.",
    );
  });

  it("appends lines and reads them back; a missing file is empty", async () => {
    const file = join(await mkdtemp(join(tmpdir(), "history-")), "h.jsonl");
    expect(await readHistory(file)).toEqual([]);
    await appendHistory([line(DAY1, "claude", "vpn")], file);
    await appendHistory([line(DAY2, "openai", "vpn")], file);
    expect((await readHistory(file)).map((l) => l.framework)).toEqual([
      "claude",
      "openai",
    ]);
  });
});

describe("compareRuns", () => {
  it("gives each framework's change, and none for a framework on one side only", () => {
    const past = [line(DAY1, "claude", "vpn"), line(DAY1, "openai", "vpn")];
    const now = [
      line(DAY2, "claude", "vpn", { ms: 5_000, dollars: 0.003 }),
      line(DAY2, "langgraph", "vpn"),
    ];
    const changes = compareRuns(now, past);
    const claude = changes.find((c) => c.framework === "claude");
    expect(claude?.delta.seconds).toBeCloseTo(-0.5);
    expect(claude?.delta.dollars).toBeCloseTo(0.5);
    expect(claude?.delta.findings).toBe(0);
    const langgraph = changes.find((c) => c.framework === "langgraph");
    expect(langgraph?.before).toBeUndefined();
    expect(langgraph?.delta.seconds).toBeNull();
    const openai = changes.find((c) => c.framework === "openai");
    expect(openai?.now).toBeUndefined();

    const table = formatComparison(changes, "the run of 2026-12-21");
    expect(table).toContain("| claude | 1 | 5.0 ↓ 50% |");
    expect(table).toContain("$0.0030 ↑ 50%");
    expect(table).toContain("| openai | 0 | — |");
  });
});

describe("pastRun", () => {
  const history = [
    line(DAY1, "claude", "vpn"),
    line(DAY2, "claude", "vpn", { toolCalls: 3 }),
    line(DAY2_LATER, "claude", "vpn", { toolCalls: 5 }),
  ];

  it("gives the run before a moment, or none in an empty history", () => {
    expect(pastRun(history, { before: DAY2_LATER })?.[0].date).toBe(DAY2);
    expect(pastRun([], {})).toBeUndefined();
  });

  it("never compares a run with itself on --vs's day", () => {
    const past = pastRun(history, { vs: "2026-12-22", before: DAY2_LATER });
    expect(past?.[0].toolCalls).toBe(3);
  });

  it("gives a day's last run with --vs, and names the days with a run otherwise", () => {
    expect(pastRun(history, { vs: "2026-12-22" })?.[0].toolCalls).toBe(5);
    expect(() => pastRun(history, { vs: "2026-12-01" })).toThrow(
      "No earlier run on 2026-12-01. Days with one: 2026-12-21, 2026-12-22.",
    );
  });
});

describe("trendByDay", () => {
  it("gives one row per day per framework, from each day's last run", () => {
    const history = [
      line("2026-12-10T10:00:00.000Z", "claude", "vpn"),
      line(DAY1, "claude", "vpn"),
      line(DAY2, "claude", "vpn", { toolCalls: 3 }),
      line(DAY2_LATER, "claude", "vpn", { toolCalls: 5 }),
      line(DAY2_LATER, "openai", "vpn"),
    ];
    const rows = trendByDay(history, 7, "2026-12-22");
    expect(
      rows.map((r) => `${r.day} ${r.framework} ${r.totals.toolCalls}`),
    ).toEqual([
      "2026-12-21 claude 8",
      "2026-12-22 claude 5",
      "2026-12-22 openai 8",
    ]);
    expect(formatTrend(rows)).toContain(
      "| 2026-12-22 | claude | 1 | 10.0 | 5 |",
    );
    expect(formatTrend([])).toBe("No run in those days.");
  });

  it("keeps each framework's latest run when a later run had one framework only", () => {
    const history = [
      line(DAY2, "claude", "vpn", { toolCalls: 3 }),
      line(DAY2, "openai", "vpn", { toolCalls: 4 }),
      line(DAY2_LATER, "claude", "vpn", { toolCalls: 5 }),
    ];
    const rows = trendByDay(history, 1, "2026-12-22");
    expect(rows.map((r) => `${r.framework} ${r.totals.toolCalls}`)).toEqual([
      "claude 5",
      "openai 4",
    ]);
  });
});

describe("parseFrameworkArgs, the history flags", () => {
  it("reads --note, --vs and --days", async () => {
    await expect(
      parseFrameworkArgs([
        "--note",
        " cache on ",
        "--vs",
        "2026-12-21",
        "--days",
        "7",
      ]),
    ).resolves.toMatchObject({ note: "cache on", vs: "2026-12-21", days: 7 });
  });

  it("refuses an empty note, a bad day and a bad count", async () => {
    await expect(parseFrameworkArgs(["--note", "  "])).rejects.toThrow(
      "--note is empty",
    );
    await expect(parseFrameworkArgs(["--vs", "21/12"])).rejects.toThrow(
      "YYYY-MM-DD",
    );
    await expect(parseFrameworkArgs(["--days", "0"])).rejects.toThrow(
      "1 to 90",
    );
  });
});
