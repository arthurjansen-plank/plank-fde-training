import { existsSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";
import { z } from "zod";

import { schemas } from "@/lib/document-model";
import {
  at,
  EVAL_DIR,
  formatRow,
  formatTotals,
  loadExpected,
  type Row,
  same,
  score,
} from "@/lib/extract-eval";

// The eval's scoring, without a model: the run itself is npm run
// extract:eval. A grader that passes everything measures nothing, so each
// rule is checked for what it refuses too.

describe("same", () => {
  it("finds expected text inside the value, ignoring case, spacing and punctuation", () => {
    expect(same("Acme Supplies", "ACME   Supplies Co.")).toBe(true);
    expect(
      same("Order 88213 arrived damaged", "Re: order 88213 - arrived damaged!"),
    ).toBe(true);
    expect(same("Acme Supplies", "Acme")).toBe(false);
    expect(same("INV-4471", 4471)).toBe(false);
  });

  it("matches whole words, not parts of them", () => {
    expect(same("88", "1880")).toBe(false);
    expect(same("INV-12", "INV-123")).toBe(false);
    expect(same("Acme Supplies", "Acme Supplies Co.")).toBe(true);
    expect(same("order 88213 arrived", "Order  88213 Arrived!")).toBe(true);
  });

  it("matches an expected text with no letters or digits only to another", () => {
    expect(same("—", "anything")).toBe(false);
    expect(same("—", "")).toBe(true);
  });

  it("wants a number equal to the cent, and null only for null", () => {
    expect(same(1551.35, 1551.35)).toBe(true);
    expect(same(1551.35, 1551.3)).toBe(false);
    expect(same(1551.35, "1551.35")).toBe(false);
    expect(same(null, null)).toBe(true);
    expect(same(null, "")).toBe(false);
  });

  it("wants every expected item of a list, and every key of a record", () => {
    expect(same(["CIPD"], ["CIPD Level 5 or above", "UK law"])).toBe(true);
    expect(same(["CIPD", "MBA"], ["CIPD Level 5"])).toBe(false);
    const fields = [
      { label: "Employee name", value: "Carlos Mendes" },
      { label: "System", value: "NetSuite (AP module)" },
    ];
    expect(
      same([{ label: "Employee name", value: "Carlos Mendes" }], fields),
    ).toBe(true);
    expect(same([{ label: "Manager", value: "Carlos Mendes" }], fields)).toBe(
      false,
    );
    expect(same({ value: "x" }, null)).toBe(false);
  });
});

describe("score and the rows", () => {
  const data = {
    vendor: "Acme Supplies Co.",
    dates: { due: "2026-12-30" },
    total: 1551.35,
  };

  it("scores each field by its path, and keeps what was wrong", () => {
    expect(at(data, "dates.due")).toBe("2026-12-30");
    expect(at(data, "dates.paid.day")).toBeUndefined();
    expect(
      score(
        {
          vendor: "Acme",
          "dates.due": "2026-12-31",
          total: 1551.35,
          terms: "Net 30",
        },
        data,
      ),
    ).toEqual({
      right: 2,
      total: 4,
      misses: [
        { field: "dates.due", expected: "2026-12-31", got: "2026-12-30" },
        { field: "terms", expected: "Net 30", got: undefined },
      ],
    });
  });

  it("prints a Markdown row a document, and the totals with percentages", () => {
    const rows: Row[] = [
      {
        file: "invoice-1.html",
        expected: "invoice",
        classified: "invoice",
        score: score({ vendor: "Acme", "dates.due": "2026-12-31" }, data),
        review: ["tax"],
      },
      {
        file: "email-4.txt",
        expected: "email",
        classified: "letter",
        score: { right: 3, total: 3, misses: [] },
        review: [],
      },
    ];
    expect(formatRow(rows[0])).toBe(
      '| invoice-1.html | invoice | invoice ✓ | 1/2 | dates.due: "2026-12-30" (expected "2026-12-31") | tax |',
    );
    expect(formatRow(rows[1])).toBe(
      "| email-4.txt | email | letter ✗ | 3/3 | — | — |",
    );
    expect(formatTotals(rows)).toBe(
      "Kinds right: 1 of 2 (50%). Fields right: 4 of 5 (80%).",
    );
  });
});

// Every property path a schema has ("dates.due", "salary.min").
function paths(node: unknown, prefix = ""): string[] {
  const json = node as {
    properties?: Record<string, unknown>;
    anyOf?: unknown[];
  };
  if (json.anyOf) return json.anyOf.flatMap((option) => paths(option, prefix));
  return Object.entries(json.properties ?? {}).flatMap(([key, child]) => [
    `${prefix}${key}`,
    ...paths(child, `${prefix}${key}.`),
  ]);
}

describe("the labeled documents", () => {
  it("are 30: 8 invoices, 8 emails, 8 job postings, 6 letters and forms", async () => {
    const { documents } = await loadExpected();
    const count = (kind: string) =>
      documents.filter((doc) => doc.kind === kind).length;
    expect(documents).toHaveLength(30);
    expect([
      count("invoice"),
      count("email"),
      count("job"),
      count("letter"),
    ]).toEqual([8, 8, 8, 6]);
  });

  it("each exist, and expect only fields their kind's schema has", async () => {
    const { documents } = await loadExpected();
    for (const doc of documents) {
      expect(existsSync(path.join(EVAL_DIR, doc.file)), doc.file).toBe(true);
      const known = paths(z.toJSONSchema(schemas[doc.kind]));
      for (const field of Object.keys(doc.fields)) {
        expect(known, `${doc.file}: ${field}`).toContain(field);
      }
    }
  });
});
