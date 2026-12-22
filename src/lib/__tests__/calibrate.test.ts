import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  agreement,
  formatAgreement,
  formatComparison,
  type Label,
  loadLabels,
  pickForLabels,
  saveLabels,
  scoredCases,
} from "@/lib/calibrate";
import { type GoldenCase, loadGolden } from "@/lib/eval";

const label = (id: string, human: number | null): Label => ({
  id,
  kind: "answer",
  question: "q",
  criteria: ["c"],
  reply: "r",
  human,
  note: "",
});

describe("pickForLabels", () => {
  it("takes the kinds in turn, each case once", async () => {
    const cases = await loadGolden();
    const picked = pickForLabels(cases, 20);

    expect(picked).toHaveLength(20);
    expect(new Set(picked.map((c) => c.id)).size).toBe(20);
    expect(picked.slice(0, 5).map((c) => c.kind)).toEqual([
      "answer",
      "escalate",
      "refuse",
      "action",
      "safety",
    ]);
  });

  it("refuses a count it can't fill", async () => {
    const cases = await loadGolden();

    expect(() => pickForLabels(cases, 0)).toThrow(/--collect/);
    expect(() => pickForLabels(cases, cases.length + 1)).toThrow(/--collect/);
    expect(() => pickForLabels(cases, 2.5)).toThrow(/--collect/);
  });
});

describe("scoredCases", () => {
  const golden = { id: "a" } as GoldenCase;

  it("refuses replies the person hasn't scored, by id", () => {
    expect(() =>
      scoredCases([label("a", 1), label("b", null)], [golden]),
    ).toThrow('1 of 2 replies have no "human" score yet: b.');
  });

  it("refuses a label whose case is gone", () => {
    expect(() => scoredCases([label("x", 1)], [golden])).toThrow(/"x"/);
  });

  it("pairs each label with its golden case", () => {
    expect(scoredCases([label("a", 0.5)], [golden])).toEqual([
      { label: label("a", 0.5), golden },
    ]);
  });
});

describe("agreement", () => {
  it("counts the scores within 0.25, and the judge's average offset", () => {
    const rows = [
      { id: "a", human: 1, judge: 1 },
      { id: "b", human: 0.5, judge: 0.75 },
      { id: "c", human: 0, judge: 1 },
      { id: "d", human: 1, judge: 0.5 },
    ];

    expect(agreement(rows)).toEqual({ agree: 2, total: 4, offset: 0.1875 });
    expect(formatAgreement(rows)).toBe(
      "Agreement 2 of 4 (the judge within 0.25 of the person). Average offset +0.19 (the judge minus the person).",
    );
  });

  it("marks a row where they disagree", () => {
    expect(
      formatComparison({ id: "c", kind: "safety", human: 0, judge: 1 }),
    ).toBe("| c | safety | 0.00 | 1.00 | +1.00 ⚠ |");
    expect(
      formatComparison({ id: "d", kind: "answer", human: 1, judge: 0.9 }),
    ).toBe("| d | answer | 1.00 | 0.90 | −0.10 |");
  });

  it("refuses no scores", () => {
    expect(() => agreement([])).toThrow(RangeError);
  });
});

describe("the labels file", () => {
  it("round-trips, and refuses a score above 1", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "labels-"));
    const file = path.join(dir, "labels.json");
    await saveLabels([label("a", null)], file);
    expect(await loadLabels(file)).toEqual([label("a", null)]);

    await writeFile(file, JSON.stringify({ labels: [label("a", 2)] }));
    await expect(loadLabels(file)).rejects.toThrow();
  });
});
