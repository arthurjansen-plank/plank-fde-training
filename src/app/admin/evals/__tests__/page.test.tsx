import { prerender } from "react-dom/static";
import { describe, expect, it, vi } from "vitest";

import type { ScoreboardEntry } from "@/lib/scoreboard";

vi.mock("next/server", () => ({ connection: async () => {} }));

const entries = vi.hoisted(() => [] as ScoreboardEntry[]);

vi.mock("@/lib/scoreboard", async (original) => ({
  ...(await original<typeof import("@/lib/scoreboard")>()),
  loadScoreboard: async () => entries,
}));
vi.mock("@/lib/eval-board", async (original) => ({
  ...(await original<typeof import("@/lib/eval-board")>()),
  loadFleet: async () => null,
  failedCalls: async () => [],
}));

import EvalsPage from "../page";

const run = (
  task: ScoreboardEntry["task"],
  commit: string,
  mean: number,
): ScoreboardEntry => ({
  at: "2026-12-22T20:00:00.000Z",
  commit,
  task,
  smoke: false,
  mean,
  margin: 0.04,
  cases: 30,
});

describe("EvalsPage", () => {
  it("shows a card per task, a FAIL under the floor and no fleet yet", async () => {
    entries.push(
      run("chat", "aaa1111", 0.9),
      run("triage", "bbb2222", 0.95),
      run("extract", "ccc3333", 0.55),
    );
    const { prelude } = await prerender(<EvalsPage />);
    const markup = await new Response(prelude).text();
    for (const task of ["chat", "triage", "extract"]) {
      expect(markup).toContain(`data-task="${task}"`);
    }
    expect(markup).toContain("0.90");
    expect(markup).toContain("<polyline");
    expect(markup.match(/FAIL/g)).toHaveLength(1);
    expect(markup).toContain("No fleet numbers yet");
  });
});
