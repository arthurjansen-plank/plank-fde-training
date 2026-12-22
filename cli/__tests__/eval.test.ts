import { describe, expect, it } from "vitest";

import { loadGolden } from "@/lib/eval";

import { pickCases, tasksOf } from "../eval";

describe("pickCases", () => {
  it("an empty --only is refused", async () => {
    const cases = await loadGolden();

    expect(() => pickCases(cases, "")).toThrow(/--only/);
    expect(() => pickCases(cases, "  ")).toThrow(/--only/);
    expect(pickCases(cases, "refuse")).toHaveLength(4);
  });

  it("gives all without --only, or the case with the id", async () => {
    const cases = await loadGolden();

    expect(pickCases(cases, undefined)).toEqual(cases);
    expect(pickCases(cases, cases[0].id)).toEqual([cases[0]]);
  });

  it("refuses an id or a kind no case has", async () => {
    const cases = await loadGolden();

    expect(() => pickCases(cases, "nope")).toThrow(
      'No case has the id or the kind "nope".',
    );
  });
});

describe("tasksOf", () => {
  it("gives one task, or all 3", () => {
    expect(tasksOf("triage")).toEqual(["triage"]);
    expect(tasksOf("all")).toEqual(["chat", "triage", "extract"]);
  });

  it("refuses any other name", () => {
    expect(() => tasksOf("judge")).toThrow(/--task/);
  });
});
