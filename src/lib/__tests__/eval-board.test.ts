import { readFileSync } from "node:fs";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { boardOf, frameworkTotals, loadFleet } from "@/lib/eval-board";
import type { ScoreboardEntry } from "@/lib/scoreboard";

const entry = (
  commit: string,
  smoke: boolean,
  mean: number,
): ScoreboardEntry => ({
  at: "2026-12-22T20:00:00.000Z",
  commit,
  task: "chat",
  smoke,
  mean,
  margin: 0.04,
  cases: smoke ? 10 : 30,
});

describe("eval board", () => {
  it("builds a card per task", () => {
    const cards = boardOf([
      entry("aaa", false, 0.8),
      entry("bbb", true, 0.5),
      entry("ccc", false, 0.9),
    ]);
    const chat = cards.find((c) => c.task === "chat");
    expect(cards.map((c) => c.task)).toEqual(["chat", "triage", "extract"]);
    expect(chat?.last?.commit).toBe("ccc");
    expect(chat?.baseline?.commit).toBe("aaa");
    expect(chat?.means).toEqual([0.8, 0.5, 0.9]);
    expect(cards.find((c) => c.task === "triage")?.last).toBeUndefined();
  });

  it("reads the frameworks totals", () => {
    const rows = frameworkTotals(readFileSync("docs/frameworks.md", "utf8"));
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({
      framework: "LangGraph",
      runs: "5",
      findings: "15",
    });
  });

  it("has no fleet numbers without the file", async () => {
    expect(await loadFleet("does/not/exist.json")).toBeNull();
  });

  it("has no fleet numbers when the file is malformed or older", async () => {
    const dir = await mkdtemp(join(tmpdir(), "fleet-"));
    await writeFile(join(dir, "bad.json"), "{ not json");
    await writeFile(join(dir, "old.json"), JSON.stringify({ merged: 3 }));
    expect(await loadFleet(join(dir, "bad.json"))).toBeNull();
    expect(await loadFleet(join(dir, "old.json"))).toBeNull();
  });

  it("orders the runs by time, whatever order the file has", () => {
    const at = (iso: string, commit: string, mean: number) => ({
      ...entry(commit, false, mean),
      at: iso,
    });
    const chat = boardOf([
      at("2026-12-23T04:00:00.000Z", "new", 0.9),
      at("2026-12-22T04:00:00.000Z", "old", 0.8),
    ]).find((c) => c.task === "chat");
    expect(chat?.baseline?.commit).toBe("old");
    expect(chat?.last?.commit).toBe("new");
    expect(chat?.means).toEqual([0.8, 0.9]);
  });
});
