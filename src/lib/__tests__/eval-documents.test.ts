import type { Browser } from "playwright-core";
import { describe, expect, it } from "vitest";

import { mockObjectModel } from "@/test/mock-model";

import { pickDocuments, scoreDocuments } from "../eval-documents";
import { loadExpected } from "../extract-eval";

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

describe("scoreDocuments", () => {
  // A browser whose pages render nothing; the first page is the slowest.
  function fakeBrowser() {
    let opened = 0;
    let closed = false;
    const browser = {
      newPage: async () => {
        const delay = opened++ === 0 ? 30 : 0;
        return {
          setContent: async () => {},
          pdf: async () => Buffer.from("pdf"),
          screenshot: async () => {
            await new Promise((resolve) => setTimeout(resolve, delay));
            return Buffer.from("png");
          },
          close: async () => {},
        };
      },
      close: async () => {
        closed = true;
      },
    };
    return { browser: browser as unknown as Browser, isClosed: () => closed };
  }

  it("returns the rows in the documents' order", async () => {
    const two = docs.filter((doc) => doc.kind !== "invoice").slice(0, 2);
    const fake = fakeBrowser();
    const done: string[] = [];
    const rows = await scoreDocuments(
      two,
      mockObjectModel({ kind: "email", data: {}, confidence: [] }),
      {
        launch: async () => fake.browser,
        onRow: (row) => done.push(row.file),
      },
    );
    expect(rows.map((row) => row.file)).toEqual(two.map((doc) => doc.file));
    expect(done).toHaveLength(2);
    expect(fake.isClosed()).toBe(true);
  });
});
