// Drives a browser toward a task, one screenshot and one action at a time:
//   npm run browse -- --start <url> "<task>"
//   npm run browse -- --start file://$PWD/src/lib/fixtures/legacy-portal.html \
//     "Find the payment status of invoice INV-4411 and report it word for word."
// Options: --model <id> (default Haiku), --max-steps <n> (15), --show (a
// visible window instead of headless). Prints each action and its reason,
// then the result. The `--` after `browse` matters: without it, npm takes
// --start for itself. Thin wrapper around browse() in src/lib/browse.ts.

import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { browse, MAX_STEPS, type Step } from "@/lib/browse";
import { chromeBrowser } from "@/lib/browser-agent";
import { chatModel } from "@/lib/web-chat";

const DIM = "\x1b[2m";
const RED = "\x1b[31m";
const RESET = "\x1b[0m";

const USAGE =
  'Usage: npm run browse -- --start <url> "<task>" [--model id] [--max-steps n] [--show]';

export function readArgs(argv: string[]) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      start: { type: "string" },
      model: { type: "string", default: "claude-haiku-5-5" },
      "max-steps": { type: "string", default: String(MAX_STEPS) },
      show: { type: "boolean", default: false },
    },
  });
  const { start, model, show } = values;
  const task = positionals.join(" ").trim();
  const maxSteps = Number(values["max-steps"]);
  if (!start || !task || !Number.isInteger(maxSteps) || maxSteps < 1) {
    throw new Error(USAGE);
  }
  if (!/^(https?|file):\/\//i.test(start) || !URL.canParse(start)) {
    throw new Error(
      `--start ${JSON.stringify(start)} isn't an address: give an http://, https:// or file:// one.\n${USAGE}`,
    );
  }
  return { start, task, model, maxSteps, show };
}

function line(step: Step, index: number): string {
  const { action } = step;
  const what =
    action.action === "click"
      ? `click ${action.x},${action.y}`
      : action.action === "type"
        ? `type ${JSON.stringify(action.text)}`
        : action.action === "press"
          ? `press ${action.key}`
          : action.action === "scroll"
            ? `scroll ${action.dy}`
            : action.action === "wait"
              ? `wait ${action.ms}ms`
              : action.action === "goto"
                ? `goto ${action.url}`
                : action.action;
  const failed = step.error ? `\n     ${RED}failed: ${step.error}${RESET}` : "";
  return `${String(index + 1).padStart(2)}. ${what.padEnd(28)} ${DIM}${action.why}${RESET}${failed}`;
}

async function main() {
  const { start, task, model, maxSteps, show } = readArgs(
    process.argv.slice(2),
  );

  const blocked: string[] = [];
  const browser = await chromeBrowser(start, {
    headless: !show,
    onBlocked: (url) => blocked.push(url),
  });
  try {
    console.log(`${DIM}${start}${RESET}\n${task}\n`);
    const result = await browse(
      task,
      start,
      chatModel({ provider: "anthropic", model }),
      browser,
      { maxSteps, on: { step: (step, i) => console.log(line(step, i)) } },
    );
    const cost =
      result.dollars === undefined
        ? "cost unknown"
        : `$${result.dollars.toFixed(4)}`;
    const label = {
      done: "Done",
      gave_up: "Gave up",
      stopped: "Stopped",
    }[result.status];
    console.log(`\n${label}: ${result.text}`);
    console.log(
      `${DIM}${result.steps.length} steps · ${result.inputTokens} in / ${result.outputTokens} out · ${cost}${blocked.length ? ` · blocked: ${blocked.join(", ")}` : ""}${RESET}`,
    );
    process.exitCode = result.status === "done" ? 0 : 2;
  } finally {
    await browser.close();
  }
}

// Only when run as a command: a test imports readArgs.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
