// Scrapes supplier records from a public page, following its next links:
//   npm run scrape <url>
//   npm run scrape <url> -- --pages 3 --limit 50 --model claude-haiku-5-5
//   npm run scrape <url> -- --pages 2 --delay 30   (robots.txt's Crawl-delay)
// Prints the records as JSON (name, hours, services, prices, contact, each in
// the page's words or null), then one line per page with its tokens.
// Thin wrapper around scrape() in src/lib/scrape.ts.

import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

import { scrape, Supplier } from "@/lib/scrape";
import { chatModel } from "@/lib/web-chat";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

const DIM = "\x1b[2m";
const RESET = "\x1b[0m";

const USAGE =
  "Usage: npm run scrape <url> [-- --pages n] [--limit n] [--delay seconds] [--model id]";

// The command's arguments, or an Error holding the usage line. A second
// positional is refused: it is a second URL, or a flag's value after a
// forgotten "--".
export function readArgs(argv: string[]) {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        pages: { type: "string", default: "1" },
        limit: { type: "string" },
        delay: { type: "string", default: "0" },
        model: { type: "string", default: "claude-haiku-5-5" },
      },
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`${reason}\n${USAGE}`);
  }
  const { values, positionals } = parsed;
  const [url, ...extra] = positionals;
  const pages = Number(values.pages);
  const delaySeconds = Number(values.delay);
  const limit = values.limit === undefined ? undefined : Number(values.limit);
  const whole = (n: number | undefined) =>
    n === undefined || (Number.isInteger(n) && n >= 1);
  if (
    !url ||
    extra.length > 0 ||
    !whole(pages) ||
    !whole(limit) ||
    !(delaySeconds >= 0)
  ) {
    throw new Error(USAGE);
  }
  return {
    url,
    pages,
    limit,
    delayMs: delaySeconds * 1000,
    model: values.model,
  };
}

async function main() {
  const { url, pages, limit, delayMs, model } = readArgs(process.argv.slice(2));

  const result = await scrape(
    url,
    Supplier,
    chatModel({ provider: "anthropic", model }),
    {
      pages,
      limit,
      delayMs,
      onPage: (page) =>
        console.error(
          `${DIM}${page.url}: ${plural(page.items, "record")}, ${page.inputTokens} in / ${page.outputTokens} out${page.truncated ? ", text cut" : ""}${RESET}`,
        ),
    },
  );
  console.log(JSON.stringify(result.items, null, 2));
  console.error(
    `${DIM}${plural(result.items.length, "record")} from ${plural(result.pages.length, "page")}, ${result.dollars === undefined ? "cost unknown" : `$${result.dollars.toFixed(4)}`}${RESET}`,
  );
}

// Only when run as a command, so a test can import readArgs.
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
