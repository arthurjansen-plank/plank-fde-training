// The reply pipeline in the terminal:
//   npm run explain "Why was my refund only $200 when I paid $250?"
//   npm run explain -- --model claude-haiku-5-5 "<question>"   (every agent on one model)
// A thin wrapper around explain() (src/lib/explainer.ts): the trace as it
// happens, dimmed, then the reply. Keys come from .env.local.

import { parseArgs } from "node:util";

import { explain, formatTrace } from "@/lib/explainer";

const DIM = "\x1b[2m";
const RESET = "\x1b[0m";

async function main() {
  const { values, positionals } = parseArgs({
    args: process.argv.slice(2),
    options: { model: { type: "string" } },
    allowPositionals: true,
  });
  const question = positionals.join(" ").trim();
  if (!question) {
    console.error(
      'Use: npm run explain "<customer question>" [-- --model <id>]',
    );
    process.exit(1);
  }

  console.log(`${DIM}Question: ${question}${RESET}\n`);
  const result = await explain(
    question,
    { trace: (event) => console.log(`${DIM}${formatTrace(event)}${RESET}`) },
    undefined,
    values.model,
  );

  const verdict = result.error
    ? "FAILED"
    : result.approved
      ? "APPROVED"
      : "NOT APPROVED";
  console.log(`\n${verdict}\n`);
  console.log(result.error ?? result.reply);
  console.log(
    `\n${DIM}(${result.turns} turns · $${result.cost.toFixed(4)})${RESET}`,
  );
  if (result.error) process.exit(1);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
