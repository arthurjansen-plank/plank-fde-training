import { readFile } from "node:fs/promises";
import path from "node:path";

import { z } from "zod";

import { type DocumentKind, KINDS } from "@/lib/document-model";
import { CASE_SOURCES } from "@/lib/eval";

// The extraction eval's scoring (cli/extract-eval.ts runs it): each labeled
// document's expected kind and fields, compared with what the engine read.
// Code-based grading, field by field: fast, and the same every run.

export const EVAL_DIR = "content/eval/documents";

export const Expected = z.object({
  documents: z.array(
    z.object({
      file: z.string().min(1),
      kind: z.enum(KINDS),
      // A path into the record ("dates.due", "salary.min") and its value.
      fields: z.record(z.string(), z.unknown()),
      source: z.enum(CASE_SOURCES),
      smoke: z.boolean().default(false),
    }),
  ),
});
export type Expected = z.infer<typeof Expected>;
export type ExpectedDocument = Expected["documents"][number];

export async function loadExpected(dir = EVAL_DIR): Promise<Expected> {
  return Expected.parse(
    JSON.parse(await readFile(path.join(dir, "expected.json"), "utf8")),
  );
}

// Letters and digits only, lower case: "Order  88213 Arrived" and
// "order 88213 arrived" are the same text.
const normal = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

// Whether the engine's value says what was expected:
// - a string is right when the expected words appear in it as whole words,
//   ignoring case, spacing and punctuation ("Acme Supplies" in "Acme Supplies
//   Co.", but not "88" in "1880"); an empty expected text only by an empty one;
// - a number when it is equal (to the cent);
// - a list when every expected item matches one of its items;
// - a record when every expected key matches;
// - null only by null.
export function same(expected: unknown, actual: unknown): boolean {
  if (expected === null) return actual === null;
  if (typeof expected === "number") {
    return typeof actual === "number" && Math.abs(actual - expected) < 0.005;
  }
  if (typeof expected === "string") {
    if (typeof actual !== "string") return false;
    const words = normal(expected);
    // Spaces around both keep a word from matching part of a longer one.
    return words === ""
      ? normal(actual) === ""
      : ` ${normal(actual)} `.includes(` ${words} `);
  }
  if (typeof expected === "boolean") return actual === expected;
  if (Array.isArray(expected)) {
    return (
      Array.isArray(actual) &&
      expected.every((item) => actual.some((got) => same(item, got)))
    );
  }
  if (typeof expected === "object") {
    if (typeof actual !== "object" || actual === null) return false;
    return Object.entries(expected).every(([key, value]) =>
      same(value, (actual as Record<string, unknown>)[key]),
    );
  }
  return false;
}

// The value at "dates.due" in a record, or undefined.
export function at(record: unknown, field: string): unknown {
  let value = record;
  for (const key of field.split(".")) {
    if (typeof value !== "object" || value === null) return undefined;
    value = (value as Record<string, unknown>)[key];
  }
  return value;
}

export type Miss = { field: string; expected: unknown; got: unknown };
export type Score = { right: number; total: number; misses: Miss[] };

export function score(fields: Record<string, unknown>, data: unknown): Score {
  const misses: Miss[] = [];
  for (const [field, expected] of Object.entries(fields)) {
    const got = at(data, field);
    if (!same(expected, got)) misses.push({ field, expected, got });
  }
  const total = Object.keys(fields).length;
  return { right: total - misses.length, total, misses };
}

export type Row = {
  file: string;
  expected: DocumentKind;
  // What classify said, or undefined when the run failed before it.
  classified?: DocumentKind;
  score: Score;
  // The fields the engine itself marked to check.
  review: string[];
  attempts?: number;
  error?: string;
};

const cell = (text: string) => text.replace(/\|/g, "\\|").replace(/\n/g, " ");
const shown = (value: unknown) =>
  value === undefined ? "missing" : JSON.stringify(value);

export const HEADER =
  "| Document | Kind | Classified | Fields | Wrong | To check |\n| --- | --- | --- | --- | --- | --- |";

export function formatRow(row: Row): string {
  const kind =
    row.classified === undefined
      ? "—"
      : row.classified === row.expected
        ? `${row.classified} ✓`
        : `${row.classified} ✗`;
  const wrong = row.error
    ? `error: ${row.error}`
    : row.score.misses
        .map(
          (miss) =>
            `${miss.field}: ${shown(miss.got)} (expected ${shown(miss.expected)})`,
        )
        .join("; ") || "—";
  return `| ${cell(row.file)} | ${row.expected} | ${kind} | ${row.score.right}/${row.score.total} | ${cell(wrong)} | ${cell(row.review.join(", ") || "—")} |`;
}

const percent = (part: number, whole: number) =>
  whole === 0 ? "0%" : `${Math.round((part / whole) * 100)}%`;

export function formatTotals(rows: Row[]): string {
  const kinds = rows.filter((row) => row.classified === row.expected).length;
  const right = rows.reduce((sum, row) => sum + row.score.right, 0);
  const total = rows.reduce((sum, row) => sum + row.score.total, 0);
  return `Kinds right: ${kinds} of ${rows.length} (${percent(kinds, rows.length)}). Fields right: ${right} of ${total} (${percent(right, total)}).`;
}
