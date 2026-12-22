// Measures the extraction engine on the 30 labeled documents in
// content/eval/documents:
//   npm run extract:eval
//   npm run extract:eval -- --only invoice-2 --model claude-haiku-5-5
// Chrome renders each document, as a PDF for an invoice and as a PNG
// otherwise (a .txt email is laid out as plain text first), so the
// repository holds no binary files and both file paths are exercised. Each
// one is classified, then extracted with its expected kind's schema, and
// compared field by field (same() in src/lib/extract-eval.ts). Prints a
// Markdown row per document, then the kinds right and the fields right.
// The run itself is scoreDocuments() in src/lib/eval-documents.ts.

import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { pickDocuments, scoreDocuments } from "@/lib/eval-documents";
import type { ModelUse } from "@/lib/extract";
import {
  formatRow,
  formatTotals,
  HEADER,
  loadExpected,
} from "@/lib/extract-eval";
import { aiModel } from "@/lib/routing";

const DIM = "\x1b[2m";
const RESET = "\x1b[0m";

async function main() {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      only: { type: "string" },
      model: { type: "string", default: "claude-haiku-5-5" },
    },
  });
  const docs = pickDocuments((await loadExpected()).documents, values.only);
  const model = aiModel("anthropic", values.model);

  const use = { inputTokens: 0, outputTokens: 0, dollars: 0 };
  const onUse = (u: ModelUse) => {
    use.inputTokens += u.inputTokens;
    use.outputTokens += u.outputTokens;
    use.dollars += u.dollars ?? 0;
  };

  const started = Date.now();
  const rows = await scoreDocuments(docs, model, {
    onUse,
    onRow: (row) =>
      console.error(
        `${DIM}${row.file}: ${row.score.right}/${row.score.total}${RESET}`,
      ),
  });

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
