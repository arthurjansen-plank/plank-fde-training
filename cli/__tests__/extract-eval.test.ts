import { describe, expect, it } from "vitest";

import { loadExpected } from "@/lib/extract-eval";

import { pickDocuments } from "../extract-eval";

const { documents: docs } = await loadExpected();

describe("pickDocuments", () => {
  it("an empty --only is refused", () => {
    expect(() => pickDocuments(docs, "")).toThrow(/--only/);
  });

  it("refuses a blank --only", () => {
    expect(() => pickDocuments(docs, "  ")).toThrow(/--only/);
  });

  it("gives all documents without --only", () => {
    expect(pickDocuments(docs, undefined)).toEqual(docs);
  });

  it("gives the documents whose file starts with --only", () => {
    expect(pickDocuments(docs, "invoice-2").map((doc) => doc.file)).toEqual([
      expect.stringMatching(/^invoice-2\./),
    ]);
  });

  it("refuses a value that matches no document", () => {
    expect(() => pickDocuments(docs, "nope")).toThrow(
      'No document starts with "nope".',
    );
  });
});
