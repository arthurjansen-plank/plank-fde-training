// Compares top-5 retrieval with the research analyst on 10 questions:
//   npm run compare:retrieval              (Voyage embeddings when the key is set)
//   npm run compare:retrieval -- --words   (word search for both)
//   npm run compare:retrieval -- --only 3  (one question, numbered from 1)
// Prints each pair with its grade, tokens and dollars, then one row per
// question ending in both columns' dollars, and the totals. Calls Haiku
// about 60 times: about $0.05. Thin wrapper around src/lib/compare-retrieval.ts.

import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

import {
  type Answer,
  compareRetrieval,
  formatRow,
  QUESTIONS,
  TOP_K,
  totals,
} from "@/lib/compare-retrieval";
import { embedder, paced } from "@/lib/embeddings";
import { chatModel } from "@/lib/web-chat";

const MODEL = "claude-haiku-5-5";
// Voyage without a payment method takes 3 requests a minute.
const VOYAGE_INTERVAL_MS = 21_000;

const DIM = "\x1b[2m";
const RESET = "\x1b[0m";

const mark = (a: Answer) => (a.grade.correct ? "✓" : "✗");
const tokens = (a: Answer) =>
  `${a.tokens.input + a.tokens.output} tokens (${a.tokens.input} in, ${a.tokens.output} out), $${a.tokens.dollars.toFixed(4)}`;
const why = (a: Answer) =>
  a.grade.correct
    ? ""
    : ` · ${[
        ...a.grade.stated.flatMap((ok, i) =>
          ok ? [] : [`fact ${i + 1} missing`],
        ),
        ...(a.grade.cites ? [] : ["no source cited"]),
      ].join(", ")}`;

// The questions to ask, each under its number in QUESTIONS: all of them, or
// the one --only names.
export function pickQuestions(only: string | undefined) {
  const all = QUESTIONS.map((question, i) => ({ n: i + 1, question }));
  if (only === undefined) return all;
  const picked = all.filter(({ n }) => String(n) === only);
  if (picked.length === 0) {
    throw new Error(
      `--only must be a question's number, 1 to ${all.length}, got "${only}".`,
    );
  }
  return picked;
}

async function main() {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: { words: { type: "boolean" }, only: { type: "string" } },
  });
  const picked = pickQuestions(values.only);
  const voyage = values.words ? undefined : embedder();
  console.log(
    `${picked.length} questions on ${MODEL}, search by ${voyage ? "meaning (voyage-3.5)" : "words"}.\n`,
  );

  const pairs = await compareRetrieval({
    questions: picked.map((p) => p.question),
    model: chatModel({ provider: "anthropic", model: MODEL }),
    embedder: voyage && paced(voyage, VOYAGE_INTERVAL_MS),
    onPair: ({ question, topK, agent }, i) => {
      const { n } = picked[i];
      console.log(`━━ Q${n}. ${question.question}`);
      console.log(`${DIM}   tests: ${question.why}${RESET}\n`);
      console.log(`  TOP-${TOP_K} ${mark(topK)} ${tokens(topK)}${why(topK)}`);
      console.log(`${DIM}   chunks: ${topK.trail.join(", ")}${RESET}`);
      console.log(topK.answer.replace(/^/gm, "   "));
      console.log(
        `\n  ANALYST ${mark(agent)} ${tokens(agent)}, ${agent.steps} steps${why(agent)}`,
      );
      console.log(
        `${DIM}${agent.trail.map((t) => `   ${t.slice(0, 140)}`).join("\n")}${RESET}`,
      );
      console.log(agent.answer.replace(/^/gm, "   "));
      console.log(`\n  ${formatRow(n, { question, topK, agent })}\n`);
    },
  });

  const top = totals(pairs.map((p) => p.topK));
  const agent = totals(pairs.map((p) => p.agent));
  console.log("━━ By question (top-5 $, analyst $)");
  pairs.forEach((pair, i) => console.log(`  ${formatRow(picked[i].n, pair)}`));
  console.log("\n━━ Totals");
  for (const [name, t] of [
    [`top-${TOP_K}`, top],
    ["analyst", agent],
  ] as const) {
    console.log(
      `  ${name.padEnd(7)} ${t.correct}/${pairs.length} correct · ${t.tokens.input + t.tokens.output} tokens · $${t.tokens.dollars.toFixed(4)}`,
    );
  }
  const wrong = (pick: (p: (typeof pairs)[number]) => Answer) =>
    pairs
      .map((p, i) => (pick(p).grade.correct ? null : `Q${picked[i].n}`))
      .filter(Boolean)
      .join(", ") || "none";
  console.log(`  top-${TOP_K} wrong: ${wrong((p) => p.topK)}`);
  console.log(`  analyst wrong: ${wrong((p) => p.agent)}`);
  process.exit(0);
}

// Runs only as a command, not when a test imports this file.
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
