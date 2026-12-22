// Measures each task on both sizes of each provider:
//   npm run routes -- --runs 2
//   npm run routes -- --task triage --provider anthropic
//   npm run routes -- --smoke   (only the cases marked smoke)
// Prints a Markdown row per task and route: the score (0 to 1), its spread
// over the runs, the cost per case and the p95 time, read back from the
// traces. A provider without a key gets "no key" rows. The calls are in
// /admin/traces under "routes" (the judge as "judge").

import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { config } from "@/lib/config";
import { type Suite, suiteFor } from "@/lib/eval-suite";
import { promptAt, SYSTEM } from "@/lib/prompts";
import {
  chatRun,
  EVAL_TASKS,
  extractRun,
  formatCell,
  HEADER,
  measure,
  type Run,
  TENANT,
  triageRun,
} from "@/lib/route-eval";
import {
  modelFor,
  modelOf,
  type Provider,
  type Route,
  ROUTE_NAMES,
} from "@/lib/routing";
import { spend } from "@/lib/tracing";

const DIM = "\x1b[2m";
const RESET = "\x1b[0m";
const PROVIDERS: Provider[] = ["anthropic", "openai"];

// --task and --provider, checked against their lists; none is all.
export function pick<T extends string>(
  flag: string,
  value: string | undefined,
  all: readonly T[],
): T[] {
  if (value === undefined) return [...all];
  if (!(all as readonly string[]).includes(value)) {
    throw new Error(`--${flag} is one of ${all.join(", ")}.`);
  }
  return [value as T];
}

// The run for a suite: the same cases the other evals load.
export async function runOf(suite: Suite): Promise<Run> {
  if (suite.task === "chat") {
    return chatRun(
      suite.cases,
      (await promptAt(`${SYSTEM}@1`)).text,
      modelFor("judge"),
    );
  }
  if (suite.task === "triage") return triageRun(suite.cases);
  return extractRun(suite.cases);
}

export function parseFlags(args: string[]) {
  const { values } = parseArgs({
    args,
    options: {
      task: { type: "string" },
      provider: { type: "string" },
      runs: { type: "string", default: "1" },
      smoke: { type: "boolean", default: false },
    },
  });
  return values;
}

async function main() {
  const values = parseFlags(process.argv.slice(2));
  const runs = Number(values.runs);
  if (!Number.isInteger(runs) || runs < 1 || runs > 5) {
    throw new Error("--runs is a whole number from 1 to 5.");
  }
  const tasks = pick("task", values.task, EVAL_TASKS);
  const providers = pick("provider", values.provider, PROVIDERS);
  const routes = ROUTE_NAMES.filter((r) =>
    providers.includes(r.split("/")[0] as Provider),
  );

  const started = new Date();
  console.log(HEADER);
  let failed = 0;
  for (const task of tasks) {
    const run = await runOf(await suiteFor(task, { smoke: values.smoke }));
    for (const route of routes as Route[]) {
      console.error(`${DIM}${task} on ${route}…${RESET}`);
      const cell = await measure(task, route, run, () => modelOf(route), runs);
      if (typeof cell.result === "object" && "error" in cell.result) failed++;
      console.log(formatCell(cell));
    }
  }

  const bill = await spend({ tenant: TENANT }, started);
  console.log(
    `\n${bill.calls} calls, $${bill.dollars.toFixed(4)} in all, the judge included (${TENANT} in /admin/traces).`,
  );
  if (!config.ai.openaiKey && providers.includes("openai")) {
    console.error(`${DIM}OpenAI's rows need OPENAI_API_KEY.${RESET}`);
  }
  // The database connection would keep the process alive.
  process.exit(failed > 0 ? 1 : 0);
}

// Only as a command: a test imports this file for pick.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
