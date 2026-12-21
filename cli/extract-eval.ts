// Measures the extraction engine on the 18 labeled documents in
// content/eval/documents:
//   npm run extract:eval
//   npm run extract:eval -- --only invoice-2 --model claude-haiku-5-5
// Chrome renders each document, as a PDF for an invoice and as a PNG
// otherwise (a .txt email is laid out as plain text first), so the
// repository holds no binary files and both file paths are exercised. Each
// one is classified, then extracted with its expected kind's schema, and
// compared field by field (same() in src/lib/extract-eval.ts). Prints a
// Markdown row per document, then the kinds right and the fields right.

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { type Browser, chromium } from "playwright-core";
import { z } from "zod";

import { schemas } from "@/lib/document-model";
import { classify, extract, type ModelUse, type Source } from "@/lib/extract";
import {
  EVAL_DIR,
  type ExpectedDocument,
  formatRow,
  formatTotals,
  HEADER,
  loadExpected,
  type Row,
  score,
} from "@/lib/extract-eval";
import { chatModel } from "@/lib/web-chat";

const DIM = "\x1b[2m";
const RESET = "\x1b[0m";
const CONCURRENCY = 3;

const escape = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// A document as the engine would receive it from a person: a PDF for an
// invoice, a screenshot for the rest.
async function render(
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

async function main() {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      only: { type: "string" },
      model: { type: "string", default: "claude-haiku-5-5" },
    },
  });
  const docs = pickDocuments((await loadExpected()).documents, values.only);
  const model = chatModel({ provider: "anthropic", model: values.model });

  const use = { inputTokens: 0, outputTokens: 0, dollars: 0 };
  const onUse = (u: ModelUse) => {
    use.inputTokens += u.inputTokens;
    use.outputTokens += u.outputTokens;
    use.dollars += u.dollars ?? 0;
  };

  const started = Date.now();
  const browser = await chromium.launch({ channel: "chrome", headless: true });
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
        console.error(
          `${DIM}${doc.file}: ${row.score.right}/${row.score.total}${RESET}`,
        );
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  } finally {
    await browser.close();
  }

  console.log(`\n${HEADER}`);
  for (const row of rows) console.log(formatRow(row));
  console.log(`\n${formatTotals(rows)}`);
  console.error(
    `${DIM}${values.model} · ${use.inputTokens} in / ${use.outputTokens} out · $${use.dollars.toFixed(4)} · ${((Date.now() - started) / 1000).toFixed(0)} s${RESET}`,
  );
}

// A test imports this file without starting a run.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
