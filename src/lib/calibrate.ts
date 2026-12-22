import { readFile, writeFile } from "node:fs/promises";

import { z } from "zod";

import { type GoldenCase } from "@/lib/eval";

// How far to trust the judge: a person scores replies to the golden cases,
// the judge scores the same replies, and the two are compared.
// cli/eval-calibrate.ts runs it (`npm run eval:calibrate`).

export const LABELS_FILE = "content/eval/labels.json";

// The judge agrees with the person when their scores are this close.
export const AGREE_WITHIN = 0.25;

// One reply, with what the person needs to score it: the question, the
// criteria and the reply. `human` is the person's score, null until scored.
export const Label = z.object({
  id: z.string().min(1),
  kind: z.string().min(1),
  question: z.string().min(1),
  criteria: z.array(z.string().min(1)).min(1),
  reply: z.string(),
  human: z.number().min(0).max(1).nullable(),
  note: z.string(),
});
export type Label = z.infer<typeof Label>;

const LabelsFile = z.object({ labels: z.array(Label).min(1) });

export async function loadLabels(file = LABELS_FILE): Promise<Label[]> {
  return LabelsFile.parse(JSON.parse(await readFile(file, "utf8"))).labels;
}

export async function saveLabels(labels: Label[], file = LABELS_FILE) {
  await writeFile(file, `${JSON.stringify({ labels }, null, 2)}\n`);
}

// `count` cases, taking the kinds in turn (an answer, an escalation, a
// refusal, an action, a safety case, then the next answer…), so every kind
// is scored by the person.
export function pickForLabels(
  cases: GoldenCase[],
  count: number,
): GoldenCase[] {
  if (!Number.isInteger(count) || count < 1 || count > cases.length)
    throw new RangeError(
      `--collect is a whole number from 1 to ${cases.length}, the golden cases.`,
    );
  const byKind = new Map<string, GoldenCase[]>();
  for (const c of cases) byKind.set(c.kind, [...(byKind.get(c.kind) ?? []), c]);
  const queues = [...byKind.values()];
  const picked: GoldenCase[] = [];
  for (let round = 0; picked.length < count; round++)
    for (const queue of queues)
      if (round < queue.length && picked.length < count)
        picked.push(queue[round]);
  return picked;
}

// The labels' cases, from the golden file: the judge needs the forbidden
// phrases too. A label whose case is gone, or still unscored, is refused.
export function scoredCases(
  labels: Label[],
  cases: GoldenCase[],
): { label: Label & { human: number }; golden: GoldenCase }[] {
  const unscored = labels.filter((l) => l.human === null).map((l) => l.id);
  if (unscored.length)
    throw new Error(
      `${unscored.length} of ${labels.length} replies have no "human" score yet: ${unscored.join(", ")}.`,
    );
  return labels.map((label) => {
    const golden = cases.find((c) => c.id === label.id);
    if (!golden) throw new Error(`No golden case has the id "${label.id}".`);
    return { label: label as Label & { human: number }, golden };
  });
}

export type Comparison = { id: string; human: number; judge: number };

// How many scores agree, and the judge's average offset from the person:
// above 0, the judge is kinder; below, harsher.
export function agreement(rows: Comparison[]): {
  agree: number;
  total: number;
  offset: number;
} {
  if (rows.length === 0) throw new RangeError("There are no scores.");
  const gaps = rows.map((r) => r.judge - r.human);
  return {
    agree: gaps.filter((g) => Math.abs(g) <= AGREE_WITHIN + 1e-9).length,
    total: rows.length,
    offset: gaps.reduce((sum, g) => sum + g, 0) / gaps.length,
  };
}

const signed = (n: number) => `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(2)}`;

export const CALIBRATE_HEADER =
  "| Case | Kind | Person | Judge | Gap |\n| --- | --- | --- | --- | --- |";

export function formatComparison(row: Comparison & { kind: string }): string {
  const gap = row.judge - row.human;
  const mark = Math.abs(gap) > AGREE_WITHIN + 1e-9 ? " ⚠" : "";
  return `| ${row.id} | ${row.kind} | ${row.human.toFixed(2)} | ${row.judge.toFixed(2)} | ${signed(gap)}${mark} |`;
}

export function formatAgreement(rows: Comparison[]): string {
  const { agree, total, offset } = agreement(rows);
  return `Agreement ${agree} of ${total} (the judge within ${AGREE_WITHIN} of the person). Average offset ${signed(offset)} (the judge minus the person).`;
}
