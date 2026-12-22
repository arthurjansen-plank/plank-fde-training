// The document eval's run, shared by `npm run extract:eval` and
// `npm run routes`: pick the labeled documents, render each one the way a
// person would send it, classify it, extract it with its expected kind's
// schema, and score the fields.

import { readFile } from "node:fs/promises";
import path from "node:path";

import type { LanguageModel } from "ai";
import { type Browser, chromium } from "playwright-core";
import type { z } from "zod";

import { schemas } from "@/lib/document-model";
import { classify, extract, type ModelUse, type Source } from "@/lib/extract";
import {
  EVAL_DIR,
  type ExpectedDocument,
  type Row,
  score,
} from "@/lib/extract-eval";

const escape = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// A document as the engine would receive it from a person: a PDF for an
// invoice, a screenshot for the rest.
export async function render(
  browser: Browser,
  doc: ExpectedDocument,
): Promise<Source> {
  const raw = await readFile(path.join(EVAL_DIR, doc.file), "utf8");
  const html = doc.file.endsWith(".txt")
    ? `<pre style="font:15px/1.5 Menlo,monospace;white-space:pre-wrap;padding:32px;margin:0">${escape(raw)}</pre>`
    : raw;
  const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
  try {
    await page.setContent(html);
    return doc.kind === "invoice"
      ? {
          kind: "file",
          data: await page.pdf({ format: "A4", printBackground: true }),
          mediaType: "application/pdf",
        }
      : {
          kind: "file",
          data: await page.screenshot({ fullPage: true }),
          mediaType: "image/png",
        };
  } finally {
    await page.close();
  }
}

// The documents --only asks for: all without it, else those whose file name
// starts with it. An empty value is refused, not read as "no filter".
export function pickDocuments(
  all: ExpectedDocument[],
  only: string | undefined,
): ExpectedDocument[] {
  if (only === undefined) return all;
  if (only.trim() === "") {
    throw new Error("--only needs the start of a document's file name.");
  }
  const docs = all.filter((doc) => doc.file.startsWith(only));
  if (docs.length === 0) throw new Error(`No document starts with "${only}".`);
  return docs;
}

export type ScoreOptions = {
  onUse?: (use: ModelUse) => void;
  // Called when a document's row is done, in completion order.
  onRow?: (row: Row) => void;
  concurrency?: number;
  // How the browser starts: Chrome by default; a test passes a fake.
  launch?: () => Promise<Browser>;
};

const launchChrome = () =>
  chromium.launch({ channel: "chrome", headless: true });

// Runs the eval on `docs` with `model`, `concurrency` documents at a time,
// and returns the rows in the documents' order. The browser is closed
// whatever happens.
export async function scoreDocuments(
  docs: ExpectedDocument[],
  model: LanguageModel,
  { onUse, onRow, concurrency = 3, launch = launchChrome }: ScoreOptions = {},
): Promise<Row[]> {
  const browser = await launch();
  const rows: Row[] = new Array(docs.length);
  try {
    let next = 0;
    const worker = async () => {
      while (next < docs.length) {
        const index = next++;
        const doc = docs[index];
        const row: Row = {
          file: doc.file,
          expected: doc.kind,
          score: score(doc.fields, undefined),
          review: [],
        };
        try {
          const source = await render(browser, doc);
          row.classified = await classify(source, model, { onUse });
          // The expected kind's schema, so a misclassified document still
          // scores its fields: the 2 numbers stay apart.
          const schema: z.ZodObject = schemas[doc.kind];
          const result = await extract(source, schema, model, { onUse });
          row.score = score(doc.fields, result.data);
          row.review = result.review;
          row.attempts = result.attempts;
        } catch (error) {
          row.error = error instanceof Error ? error.message : String(error);
        }
        rows[index] = row;
        onRow?.(row);
      }
    };
    await Promise.all(Array.from({ length: concurrency }, worker));
  } finally {
    await browser.close();
  }
  return rows;
}
