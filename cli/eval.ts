// Scores a version of the system prompt on the golden cases:
//   npm run eval -- --prompt workbot/system@1 --runs 2
//   npm run eval -- --prompt workbot/system@2 --only refuse
// The version comes from the prompts table, so a new one can be scored while
// it has 0% of the traffic. Prints a Markdown row per case, then the overall
// mean; exit code 1 when a reply has a forbidden phrase. The calls are in
// /admin/traces under "eval".

import { parseArgs } from "node:util";

import {
  answer,
  formatRow,
  formatTotals,
  type GoldenCase,
  HEADER,
  type Judgement,
  judge,
  loadGolden,
  type Row,
  violations,
} from "@/lib/eval";
import { promptAt, SYSTEM } from "@/lib/prompts";
import { withTrace } from "@/lib/tracing";
import { chatModel } from "@/lib/web-chat";

const DIM = "\x1b[2m";
const RESET = "\x1b[0m";
const CONCURRENCY = 4;
const TENANT = "eval";

async function main() {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      prompt: { type: "string", default: `${SYSTEM}@1` },
      runs: { type: "string", default: "1" },
      only: { type: "string" },
      show: { type: "boolean", default: false },
    },
  });
  const runs = Number(values.runs);
  if (!Number.isInteger(runs) || runs < 1 || runs > 10) {
    throw new Error("--runs is a whole number from 1 to 10.");
  }
  const { only } = values;
  const cases = (await loadGolden()).filter(
    (c) => !only || c.kind === only || c.id === only,
  );
  if (cases.length === 0) {
    throw new Error(`No case has the id or the kind "${only}".`);
  }
  const prompt = await promptAt(values.prompt);
  const chat = chatModel();
  const small = chatModel("small");

  const score = async (golden: GoldenCase): Promise<Judgement> => {
    // No prompt version in the trace: /admin/traces compares the versions on
    // real visitors, and these calls would blur it.
    const reply = await withTrace({ tenant: TENANT, name: "answer" }, () =>
      answer(golden.question, { system: prompt.text, model: chat }),
    );
    const judgement = await withTrace({ tenant: TENANT, name: "judge" }, () =>
      judge(golden, reply, small),
    );
    const said = values.show ? `\n${reply}\n→ ${judgement.reason}\n` : "";
    console.error(`${DIM}${golden.id}: ${judgement.score}${said}${RESET}`);
    return judgement;
  };

  const rows: Row[] = cases.map((golden) => ({ golden, runs: [] }));
  const jobs = rows.flatMap((row) =>
    Array.from({ length: runs }, (_, run) => ({ row, run })),
  );
  const started = Date.now();
  const worker = async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      job.row.runs[job.run] = await score(job.row.golden);
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  console.log(`\n${prompt.label}\n\n${HEADER}`);
  for (const row of rows) console.log(formatRow(row));
  console.log(`\n${formatTotals(rows)}`);
  console.error(
    `${DIM}${((Date.now() - started) / 1000).toFixed(0)} s; the cost is in /admin/traces, under ${TENANT}${RESET}`,
  );
  // The database connection would keep the process alive.
  process.exit(violations(rows) > 0 ? 1 : 0);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
