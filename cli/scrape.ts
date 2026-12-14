// Scrapes supplier records from a public page, following its next links:
//   npm run scrape <url>
//   npm run scrape <url> -- --pages 3 --limit 50 --model claude-haiku-5-5
// Prints the records as JSON (name, hours, services, prices, contact, each in
// the page's words or null), then one line per page with its tokens.
// Thin wrapper around scrape() in src/lib/scrape.ts.

import { parseArgs } from "node:util";

import { scrape, Supplier } from "@/lib/scrape";
import { chatModel } from "@/lib/web-chat";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

const DIM = "\x1b[2m";
const RESET = "\x1b[0m";

async function main() {
  const { values, positionals } = parseArgs({
    args: process.argv.slice(2),
    allowPositionals: true,
    options: {
      pages: { type: "string", default: "1" },
      limit: { type: "string" },
      model: { type: "string", default: "claude-haiku-5-5" },
    },
  });
  const url = positionals[0];
  const pages = Number(values.pages);
  const limit = values.limit === undefined ? undefined : Number(values.limit);
  if (!url || !Number.isInteger(pages) || pages < 1) {
    console.error(
      "Usage: npm run scrape <url> [-- --pages n] [--limit n] [--model id]",
    );
    process.exit(1);
  }

  const result = await scrape(
    url,
    Supplier,
    chatModel({ provider: "anthropic", model: values.model }),
    {
      pages,
      limit,
      onPage: (page) =>
        console.error(
          `${DIM}${page.url}: ${plural(page.items, "record")}, ${page.inputTokens} in / ${page.outputTokens} out${page.truncated ? ", text cut" : ""}${RESET}`,
        ),
    },
  );
  console.log(JSON.stringify(result.items, null, 2));
  console.error(
    `${DIM}${plural(result.items.length, "record")} from ${plural(result.pages.length, "page")}, $${result.dollars.toFixed(4)}${RESET}`,
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
