import { describe, expect, it, vi } from "vitest";

import type { IntakeCase } from "@/lib/eval";
import {
  formatCell,
  measure,
  TENANT,
  traceName,
  triageRun,
} from "@/lib/route-eval";
import { traced } from "@/lib/tracing";
import { mockObjectModel } from "@/test/mock-model";

const cases: IntakeCase[] = [
  {
    id: "dock",
    message: "Both scanners at the dock died; three trucks are waiting.",
    team: "operations",
    priority: "high",
    source: "golden",
    smoke: false,
  },
  {
    id: "taxi",
    message: "I paid US$86 for a taxi and wasn't reimbursed.",
    team: "finance",
    priority: "medium",
    source: "golden",
    smoke: false,
  },
];

// A model that triages every message the same way.
const triagesAs = (team: string, priority: string) =>
  traced(mockObjectModel({ title: "A title", body: "A body", team, priority }));

describe("measure", () => {
  it("scores the runs and reads the bill back from the traces", async () => {
    const cell = await measure(
      "triage",
      "anthropic/small",
      triageRun(cases),
      () => triagesAs("operations", "high"),
      2,
    );
    // Right on the dock (1), wrong on the taxi (0): 0.5 on each run.
    expect(cell.result).toEqual({
      mean: 0.5,
      spread: 0,
      dollarsPerCase: expect.any(Number),
      p95: expect.any(Number),
    });
  });

  it("says no key for a provider without one, and calls nothing", async () => {
    const model = vi.fn(() => triagesAs("finance", "low"));
    const cell = await measure(
      "triage",
      "openai/small",
      triageRun(cases),
      model,
      1,
    );
    expect(cell.result).toBe("no key");
    expect(model).not.toHaveBeenCalled();
  });

  it("turns a failed run into the cell's error, so the table goes on", async () => {
    const cell = await measure(
      "triage",
      "anthropic/large",
      async () => {
        throw new Error("overloaded\nmore detail");
      },
      () => triagesAs("finance", "low"),
      1,
    );
    expect(cell.result).toEqual({ error: "overloaded" });
  });
});

describe("formatCell", () => {
  it("prints a Markdown row with the model id, and no key or error rows", () => {
    expect(
      formatCell({
        task: "chat",
        route: "anthropic/small",
        result: {
          mean: 0.875,
          spread: 0.05,
          dollarsPerCase: 0.00123,
          p95: 2345,
        },
      }),
    ).toBe(
      "| chat | anthropic/small | claude-haiku-5-5 | 0.88 | 0.05 | $0.0012 | 2.3 s |",
    );
    expect(
      formatCell({ task: "extract", route: "openai/large", result: "no key" }),
    ).toBe("| extract | openai/large | gpt-5.4 | no key | | | |");
    expect(
      formatCell({
        task: "triage",
        route: "anthropic/large",
        result: { error: "a | b" },
      }),
    ).toContain("error: a \\| b");
  });

  it("names a cell's traces by task and route, under the routes tenant", () => {
    expect(TENANT).toBe("routes");
    expect(traceName("chat", "anthropic/large")).toBe("chat anthropic/large");
  });
});
