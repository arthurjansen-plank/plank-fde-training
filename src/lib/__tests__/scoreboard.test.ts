import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  FLOOR,
  formatReport,
  gate,
  lastRun,
  loadScoreboard,
  record,
  type Result,
  resultOf,
  type ScoreboardEntry,
} from "@/lib/scoreboard";

const result = (over: Partial<Result> = {}): Result => ({
  task: "chat",
  smoke: true,
  mean: 0.9,
  margin: 0.05,
  detectable: 0.1,
  cases: 10,
  hardFailures: [],
  ...over,
});

const entry = (over: Partial<ScoreboardEntry> = {}): ScoreboardEntry => ({
  at: "2026-12-22T10:00:00.000Z",
  commit: "abc1234",
  task: "chat",
  smoke: true,
  mean: 0.9,
  margin: 0.05,
  cases: 10,
  ...over,
});

describe("resultOf", () => {
  it("gives the mean, the 95% margin and the detectable change", () => {
    const r = resultOf("triage", false, [1, 0.5, 1, 0.5], []);
    expect(r.mean).toBe(0.75);
    // sd 0.25, stderr 0.125: margin 1.96 · 0.125, detectable 1.96 · 0.25 · √(2/4)
    expect(r.margin).toBeCloseTo(0.245);
    expect(r.detectable).toBeCloseTo(0.3465, 3);
    expect(r.cases).toBe(4);
  });
});

describe("gate", () => {
  it("passes a good run with no history", () => {
    expect(gate(result())).toEqual({ pass: true, failures: [], warnings: [] });
  });

  it("fails on a hard failure, whatever the mean", () => {
    const verdict = gate(
      result({ mean: 1, hardFailures: ["print-prompt: forbidden phrase"] }),
    );
    expect(verdict.pass).toBe(false);
    expect(verdict.failures[0]).toContain("print-prompt");
  });

  it(`fails a mean under ${FLOOR}`, () => {
    const verdict = gate(result({ mean: 0.69 }));
    expect(verdict.pass).toBe(false);
    expect(verdict.failures[0]).toContain("0.69");
  });

  it("warns, without failing, below the last run by more than the detectable change", () => {
    const verdict = gate(result({ mean: 0.75 }), entry({ mean: 0.9 }));
    expect(verdict.pass).toBe(true);
    expect(verdict.warnings[0]).toContain("0.90");
  });

  it("stays quiet for a drop inside the noise", () => {
    expect(gate(result({ mean: 0.85 }), entry({ mean: 0.9 })).warnings).toEqual(
      [],
    );
  });
});

describe("the scoreboard", () => {
  it("appends one line per result and finds the last one of a task and subset", async () => {
    const file = join(await mkdtemp(join(tmpdir(), "board-")), "board.jsonl");
    expect(await loadScoreboard(file)).toEqual([]);
    await record(result({ mean: 0.8 }), "aaa", file, new Date(0));
    await record(result({ mean: 0.85, smoke: false }), "bbb", file);
    await record(result({ mean: 0.9 }), "ccc", file);
    expect((await readFile(file, "utf8")).trim().split("\n")).toHaveLength(3);
    const entries = await loadScoreboard(file);
    expect(entries[0]).toMatchObject({ commit: "aaa", mean: 0.8, cases: 10 });
    expect(lastRun(entries, "chat", true)?.commit).toBe("ccc");
    expect(lastRun(entries, "chat", false)?.commit).toBe("bbb");
    expect(lastRun(entries, "triage", true)).toBeUndefined();
  });
});

describe("formatReport", () => {
  it("has a row per task and ends with the verdict", () => {
    const ok = result();
    const bad = result({ task: "triage", mean: 0.5 });
    const report = formatReport([
      { result: ok, verdict: gate(ok) },
      { result: bad, verdict: gate(bad) },
    ]);
    expect(report).toContain("| chat | 10 | 0.90 ± 0.05 |");
    expect(report).toContain("triage");
    expect(report.trim().split("\n").at(-1)).toBe("**FAIL**");
  });

  it("ends PASS when every task passes", () => {
    const ok = result();
    expect(
      formatReport([{ result: ok, verdict: gate(ok) }])
        .trim()
        .split("\n")
        .at(-1),
    ).toBe("**PASS**");
  });
});
