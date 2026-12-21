import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { StoredDocument } from "@/lib/documents";
import { ACME_INVOICE } from "@/test/documents";

import { DocumentFields, labelOf, textOf } from "../document-fields";
import { DocumentsSection } from "../documents-section";

const DOCUMENT: StoredDocument = {
  id: "5d1f0e9c-2b3a-4c4d-8e5f-6a7b8c9d0e1f",
  requestId: "1b2c3d4e-5f60-4a7b-8c9d-0e1f2a3b4c5d",
  kind: "invoice",
  name: "invoice-1.pdf",
  data: ACME_INVOICE,
  confidence: {
    vendor: 0.97,
    number: 0.96,
    dates: 0.9,
    currency: 0.95,
    lines: 0.9,
    subtotal: 0.95,
    tax: 0.62,
    total: 0.97,
  },
  review: ["tax", "terms"],
  createdAt: new Date("2026-12-16T15:04:00Z"),
};

const fieldRow = (html: string, key: string) =>
  html.match(new RegExp(`<div data-field="${key}".*?</div>`))?.[0] ?? "";

describe("DocumentFields", () => {
  const html = renderToStaticMarkup(
    <DocumentFields
      data={DOCUMENT.data}
      confidence={DOCUMENT.confidence}
      review={DOCUMENT.review}
    />,
  );

  it("shows each field with its value and confidence", () => {
    const total = fieldRow(html, "total");
    expect(total).toContain("Total");
    expect(total).toContain("1551.35");
    expect(total).toContain("97%");
    expect(total).not.toContain("Check");
    expect(fieldRow(html, "dates")).toContain(
      "issued 2026-12-01 · due 2026-12-31",
    );
    expect(html).toContain("<li>description Toner cartridge, HP 59A");
  });

  it("marks Check on the fields to review: under 0.7, or with no score", () => {
    expect(fieldRow(html, "tax")).toContain("62%");
    expect(fieldRow(html, "tax")).toContain(">Check</span>");
    expect(fieldRow(html, "terms")).toContain("no score");
    expect(fieldRow(html, "terms")).toContain(">Check</span>");
    expect(html.match(/>Check</g)).toHaveLength(2);
  });

  it("says when no fields were read", () => {
    const empty = renderToStaticMarkup(
      <DocumentFields data={{}} confidence={{}} review={[]} />,
    );
    expect(empty).toContain("No fields were read.");
    expect(empty).not.toContain("<dl");
  });

  it("escapes what the document said", () => {
    const evil = renderToStaticMarkup(
      <DocumentFields
        data={{ vendor: "<img src=x onerror=alert(1)>" }}
        confidence={{}}
        review={[]}
      />,
    );
    expect(evil).not.toContain("<img");
  });

  it("labels and writes values plainly", () => {
    expect(labelOf("unitPrice")).toBe("Unit price");
    expect(textOf(null)).toBe("—");
    expect(textOf([])).toBe("—");
    expect(textOf(["a", "b"])).toBe("a, b");
    expect(textOf({ min: 21.5, max: null })).toBe("min 21.5");
  });
});

describe("DocumentsSection", () => {
  it("shows each document's kind, name and how many fields to check", () => {
    const html = renderToStaticMarkup(
      <DocumentsSection documents={[DOCUMENT]} />,
    );
    expect(html).toContain('aria-label="Documents"');
    expect(html).toContain("invoice-1.pdf");
    expect(html).toContain('<b class="text-foreground">Invoice</b>');
    expect(html).toContain('<b class="text-foreground">2</b> to check');
  });

  it("renders nothing for a request typed in", () => {
    expect(renderToStaticMarkup(<DocumentsSection documents={[]} />)).toBe("");
  });
});
