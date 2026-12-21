// Reads a document into a typed record:
//   npm run extract <file or url>
//   npm run extract content/eval/documents/email-1.txt -- --as email
//   npm run extract https://example.com/invoice -- --model claude-haiku-5-5
// A .pdf, .png, .jpg or .webp goes to the model whole; .html is read as its
// text; anything else as plain text. Without --as, the document is
// classified first. Prints the kind, the record as JSON, each field's
// confidence (⚠ under 0.7), the fields to check, then attempts and cost.
// One file or url: a kind goes in --as, a second argument is refused.
// Thin wrapper around src/lib/extract.ts.

import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { z } from "zod";

import { type DocumentKind, KINDS, schemas } from "@/lib/document-model";
import {
  classify,
  extract,
  fromPath,
  type ModelUse,
  prepare,
  THRESHOLD,
} from "@/lib/extract";
import { chatModel } from "@/lib/web-chat";

const DIM = "\x1b[2m";
const YELLOW = "\x1b[33m";
const RESET = "\x1b[0m";

const isKind = (value: string | undefined): value is DocumentKind =>
  KINDS.some((kind) => kind === value);

const USAGE = `Usage: npm run extract <file or url> [-- --as ${KINDS.join("|")}] [--model id]`;

function parse(argv: string[]) {
  try {
    return parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        as: { type: "string" },
        model: { type: "string", default: "claude-haiku-5-5" },
      },
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`${reason}\n${USAGE}`);
  }
}

export function readArgs(argv: string[]) {
  const { values, positionals } = parse(argv);
  const [target, extra] = positionals;
  if (extra !== undefined) {
    const hint = isKind(extra)
      ? `Give the kind with --as ${extra}.`
      : `One file or url at a time: "${extra}" is extra.`;
    throw new Error(`${hint}\n${USAGE}`);
  }
  const { as, model } = values;
  if (!target || (as !== undefined && !isKind(as))) throw new Error(USAGE);
  return { target, as, model };
}

async function main() {
  const { target, as, model: modelId } = readArgs(process.argv.slice(2));

  const model = chatModel({ provider: "anthropic", model: modelId });
  const use = { inputTokens: 0, outputTokens: 0, dollars: 0, unknown: false };
  const onUse = (u: ModelUse) => {
    use.inputTokens += u.inputTokens;
    use.outputTokens += u.outputTokens;
    if (u.dollars === undefined) use.unknown = true;
    else use.dollars += u.dollars;
  };

  // A page is fetched once, here, so classify and extract read the same text.
  const source = /^https?:\/\//i.test(target)
    ? await prepare({ kind: "url", url: target })
    : await fromPath(target);
  const kind = as ?? (await classify(source, model, { onUse }));
  console.log(`${kind} (${as ? "given" : "classified"})\n`);

  // Any of the 4: the record is printed, not used by its type.
  const schema: z.ZodObject = schemas[kind];
  const result = await extract(source, schema, model, { onUse });
  console.log(JSON.stringify(result.data, null, 2));

  console.log("\nConfidence");
  for (const field of Object.keys(schema.shape)) {
    const score = result.confidence[field];
    const shown = score === undefined ? "none" : score.toFixed(2);
    const doubtful = result.review.includes(field);
    console.log(
      `  ${doubtful ? `${YELLOW}⚠` : " "} ${field.padEnd(18)} ${shown}${doubtful ? RESET : ""}`,
    );
  }
  console.log(
    `\nTo check (under ${THRESHOLD}): ${result.review.length ? result.review.join(", ") : "none"}`,
  );
  console.error(
    `${DIM}${result.attempts} ${result.attempts === 1 ? "attempt" : "attempts"} · ${use.inputTokens} in / ${use.outputTokens} out · ${use.unknown ? "cost unknown" : `$${use.dollars.toFixed(4)}`}${RESET}`,
  );
}

// Only as a command: a test imports readArgs.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
