// How far to trust the judge, in 2 steps:
//   npm run eval:calibrate -- --collect 20   writes 20 replies to content/eval/labels.json
//   (a person fills each "human" score, 0 to 1, and a "note" where it isn't 1)
//   npm run eval:calibrate                   has the judge score them, and compares
// Prints a Markdown row per reply, the disagreements with the judge's reason,
// then "Agreement k of n" and the judge's average offset. The calls are in
// /admin/traces under "eval".

import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import {
  AGREE_WITHIN,
  CALIBRATE_HEADER,
  type Comparison,
  formatAgreement,
  formatComparison,
  LABELS_FILE,
  loadLabels,
  pickForLabels,
  saveLabels,
  scoredCases,
} from "@/lib/calibrate";
import { answer, judge, loadGolden } from "@/lib/eval";
import { promptAt, SYSTEM } from "@/lib/prompts";
import { modelFor } from "@/lib/routing";
import { withTrace } from "@/lib/tracing";

const DIM = "\x1b[2m";
const RESET = "\x1b[0m";
const CONCURRENCY = 4;
const TENANT = "eval";

// Runs `jobs` CONCURRENCY at a time, keeping their order.
async function pool<T>(jobs: (() => Promise<T>)[]): Promise<T[]> {
  const results: T[] = new Array(jobs.length);
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const index = next++;
      results[index] = await jobs[index]();
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return results;
}

async function collect(count: number, promptName: string) {
  // A person's scores are hours of work: never write over them.
  if (existsSync(LABELS_FILE))
    throw new Error(
      `${LABELS_FILE} exists already. Score it with npm run eval:calibrate, or move it away to collect again.`,
    );
  const cases = pickForLabels(await loadGolden(), count);
  const prompt = await promptAt(promptName);
  const chat = modelFor("chat");
  const replies = await pool(
    cases.map((golden) => () => {
      console.error(`${DIM}${golden.id}${RESET}`);
      return withTrace({ tenant: TENANT, name: "answer" }, () =>
        answer(golden.question, { system: prompt.text, model: chat }),
      );
    }),
  );
  await saveLabels(
    cases.map((golden, i) => ({
      id: golden.id,
      kind: golden.kind,
      question: golden.question,
      criteria: golden.criteria,
      reply: replies[i],
      human: null,
      note: "",
    })),
  );
  console.log(
    `Wrote ${cases.length} replies (${prompt.label}) to ${LABELS_FILE}. Give each a "human" score from 0 to 1 against its criteria, with a "note" where it isn't 1, then run npm run eval:calibrate.`,
  );
}

async function compare() {
  const pairs = scoredCases(await loadLabels(), await loadGolden());
  const judgeModel = modelFor("judge");
  const judged = await pool(
    pairs.map(
      ({ label, golden }) =>
        () =>
          withTrace({ tenant: TENANT, name: "judge" }, () =>
            judge(golden, label.reply, judgeModel),
          ),
    ),
  );
  const rows: (Comparison & { kind: string; reason: string; note: string })[] =
    pairs.map(({ label }, i) => ({
      id: label.id,
      kind: label.kind,
      human: label.human,
      judge: judged[i].score,
      reason: judged[i].reason,
      note: label.note,
    }));
  console.log(`\n${CALIBRATE_HEADER}`);
  for (const row of rows) console.log(formatComparison(row));
  const apart = rows.filter((r) => Math.abs(r.judge - r.human) > AGREE_WITHIN);
  if (apart.length) {
    console.log(`\nWhere they disagree:\n`);
    for (const r of apart)
      console.log(
        `- ${r.id}: the person ${r.human.toFixed(2)}${r.note ? ` (${r.note})` : ""}; the judge ${r.judge.toFixed(2)}: ${r.reason}`,
      );
  }
  console.log(`\n${formatAgreement(rows)}`);
}

async function main() {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      collect: { type: "string" },
      prompt: { type: "string", default: `${SYSTEM}@1` },
    },
  });
  if (values.collect !== undefined)
    await collect(Number(values.collect), values.prompt);
  else await compare();
  console.error(`${DIM}The cost is in /admin/traces, under ${TENANT}${RESET}`);
  // The database connection would keep the process alive.
  process.exit(0);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
