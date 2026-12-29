import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  Email,
  Invoice,
  JobPosting,
  KIND_LABELS,
  KINDS,
  Letter,
  schemas,
} from "@/lib/document-model";

// The schemas are the model's instructions: what reaches it is the JSON
// Schema, so every field must carry its description there.

type Json = {
  description?: string;
  properties?: Record<string, Json>;
  items?: Json;
  anyOf?: Json[];
  enum?: unknown[];
};

// Every property under a schema, with its path, through arrays and nullables.
function properties(node: Json, path = ""): { path: string; node: Json }[] {
  const found: { path: string; node: Json }[] = [];
  for (const [key, child] of Object.entries(node.properties ?? {})) {
    found.push({ path: `${path}${key}`, node: child });
    found.push(...nested(child, `${path}${key}.`));
  }
  return found;
}
function nested(node: Json, path: string): { path: string; node: Json }[] {
  if (node.properties) return properties(node, path);
  if (node.items) return nested(node.items, `${path}[].`.replace(".[]", "[]"));
  return (node.anyOf ?? []).flatMap((option) => nested(option, path));
}

describe("the document schemas", () => {
  it("are the 4 kinds, each with a label a classifier can apply", () => {
    expect(KINDS).toEqual(["invoice", "email", "letter", "job"]);
    expect(Object.keys(KIND_LABELS)).toEqual(KINDS);
  });

  it.each(KINDS)("describe every field of %s for the model", (kind) => {
    const fields = properties(z.toJSONSchema(schemas[kind]) as Json);
    expect(fields.length).toBeGreaterThan(5);
    const undescribed = fields
      .filter(({ node }) => !node.description?.trim())
      .map(({ path }) => path);
    expect(undescribed).toEqual([]);
  });

  it("explain each enum value in its description", () => {
    const enums = [
      Email.shape.intent,
      Email.shape.urgency,
      JobPosting.shape.workplace,
    ];
    for (const field of enums) {
      for (const value of field.options) {
        expect(field.description).toContain(`${value}:`);
      }
    }
    // A complaint stays a complaint when it asks for a fix.
    expect(Email.shape.intent.description).toMatch(
      /complaint: something went wrong[^.]*even if it also asks for a fix/,
    );
  });

  it("take null for what a document doesn't state", () => {
    expect(
      Letter.parse({
        from: null,
        to: null,
        date: null,
        subject: null,
        summary: "A blank visitor form.",
        fields: [{ label: "Host", value: null }],
        requested: null,
      }).fields,
    ).toEqual([{ label: "Host", value: null }]);
    expect(
      JobPosting.parse({
        title: "Warehouse associate",
        company: null,
        location: null,
        salary: { min: null, max: null, currency: null, period: null },
        requirements: [],
        responsibilities: [],
        workplace: "onsite",
      }).salary.min,
    ).toBeNull();
  });

  it("refuse a date or an amount written the way a page shows it", () => {
    const invoice = {
      vendor: "Acme Supplies Co.",
      vendor_email: null,
      vendor_phone: null,
      number: "INV-4471",
      dates: { issued: "2026-12-01", due: "2026-12-31", paid: null },
      currency: "USD",
      lines: [
        { description: "Paper", quantity: 25, unitPrice: 38, amount: 950 },
      ],
      subtotal: 1400,
      tax: 151.35,
      total: 1551.35,
      terms: "Net 30",
    };
    expect(Invoice.safeParse(invoice).success).toBe(true);

    const wrong = Invoice.safeParse({
      ...invoice,
      dates: { ...invoice.dates, due: "Dec 31, 2026" },
      currency: "$",
      total: "$1,551.35",
    });
    expect(wrong.success).toBe(false);
    // Each issue names its field, so a retry can tell the model what to fix.
    expect(wrong.error?.issues.map((issue) => issue.path.join("."))).toEqual([
      "dates.due",
      "currency",
      "total",
    ]);
  });
});
