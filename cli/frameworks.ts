// Runs the research agent on LangGraph.js, the Claude Agent SDK and the OpenAI
// Agents SDK over the topics in content/eval/topics.json, on Haiku:
//   npm run frameworks
//   npm run frameworks -- --only langgraph      (one framework)
//   npm run frameworks -- --topic vpn           (one topic)
//   npm run frameworks -- --topic vpn --thread t1   (LangGraph's thread)
//   npm run frameworks -- --note "cache on"     (saved with the run)
//   npm run frameworks -- --vs 2026-12-21       (the last run against that day)
//   npm run frameworks -- --days 7              (one row per day per framework)
// Prints a row per run, then the totals with their change against the previous
// saved run, writes each run's report to .data/frameworks/ and appends the rows
// to docs/frameworks-history.jsonl. --vs and --days only read that file: they
// run nothing. Thin wrapper around src/lib/frameworks/.

import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { config } from "@/lib/config";
import { runClaude } from "@/lib/frameworks/claude";
import {
  checkRun,
  formatRunRow,
  FRAMEWORKS,
  parseFrameworkArgs,
  reportPath,
  totalsByFramework,
} from "@/lib/frameworks/compare";
import {
  appendHistory,
  compareRuns,
  formatComparison,
  formatTrend,
  historyLine,
  type HistoryLine,
  pastRun,
  readHistory,
  runsOf,
  trendByDay,
} from "@/lib/frameworks/history";
import { checkpointerFor, runLangGraph } from "@/lib/frameworks/langgraph";
import { runOpenAI } from "@/lib/frameworks/openai";
import type { ResearchResult } from "@/lib/frameworks/researcher";
import { loadTopics } from "@/lib/frameworks/topics";
import { aiModel } from "@/lib/routing";

const MODEL = "claude-haiku-5-5";

const report = (result: ResearchResult) =>
  [
    `# ${result.framework}: ${result.topic}`,
    result.report,
    "## Findings",
    result.findings.map((f) => `- ${f.text} (${f.source})`).join("\n"),
  ].join("\n\n") + "\n";

// The history's last run against `--vs`'s day, or each day's last run: they
// read the file only.
function readOnly(
  history: HistoryLine[],
  args: { vs?: string; days?: number },
) {
  if (args.days !== undefined) {
    const today = new Date().toISOString().slice(0, 10);
    console.log(formatTrend(trendByDay(history, args.days, today)));
  }
  if (args.vs !== undefined) {
    const latest = runsOf(history).at(-1);
    if (!latest)
      throw new Error("The history is empty: run npm run frameworks first.");
    const past = pastRun(history, { vs: args.vs, before: latest[0].date });
    if (past) {
      console.log(`\nThe run of ${latest[0].date} (${latest[0].commit})`);
      console.log(
        formatComparison(
          compareRuns(latest, past),
          `the run of ${past[0].date} (${past[0].commit})`,
        ),
      );
    }
  }
}

async function main() {
  const args = await parseFrameworkArgs(process.argv.slice(2));
  const history = await readHistory();
  if (args.vs !== undefined || args.days !== undefined) {
    readOnly(history, args);
    return;
  }
  const date = new Date().toISOString();
  const commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], {
    encoding: "utf8",
  }).trim();
  const saved: HistoryLine[] = [];
  const topics = (await loadTopics()).filter(
    (t) => args.topic === undefined || t.id === args.topic,
  );
  const model = aiModel("anthropic", MODEL);
  // The type allows a model's id; aiModel always gives the model itself.
  if (typeof model === "string") throw new Error("Expected a model object.");
  const checkpointer = checkpointerFor(
    config.database.driver === "postgres" ? config.database.url : "",
  );
  const runners = {
    langgraph: (question: string, id: string) =>
      runLangGraph({
        topic: question,
        model,
        threadId: args.thread ?? `${id}-${Date.now()}`,
        checkpointer,
      }),
    claude: (question: string) => runClaude({ topic: question, model: MODEL }),
    openai: (question: string) => runOpenAI({ topic: question, model }),
  };

  console.log(
    "| framework | topic | seconds | tool calls | tokens in | tokens out | dollars | findings |",
  );
  console.log("| --- | --- | --- | --- | --- | --- | --- | --- |");
  const results: ResearchResult[] = [];
  for (const topic of topics) {
    for (const framework of args.only ? [args.only] : FRAMEWORKS) {
      // A failed run is reported and the others still run.
      try {
        const run = await runners[framework](topic.question, topic.id);
        // The row and the file name use the topic's id, not its question.
        const result = { ...run, topic: topic.id };
        try {
          checkRun(run);
        } catch (error) {
          // Its tokens were spent: the totals count them.
          results.push(result);
          saved.push(
            historyLine(result, {
              date,
              commit,
              note: args.note,
              failed: true,
            }),
          );
          throw new Error(
            `${error instanceof Error ? error.message : String(error)} ($${run.dollars.toFixed(4)} spent)`,
          );
        }
        const file = reportPath(result);
        await mkdir(path.dirname(file), { recursive: true });
        await writeFile(file, report(result));
        results.push(result);
        saved.push(historyLine(result, { date, commit, note: args.note }));
        console.log(formatRunRow(result));
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        console.error(`${framework} on ${topic.id} failed: ${reason}`);
        process.exitCode = 1;
      }
    }
  }

  console.log("\nTotals");
  for (const t of totalsByFramework(results)) {
    console.log(
      `  ${t.framework.padEnd(9)} ${t.runs} runs · ${(t.ms / 1000).toFixed(1)} s · ${t.toolCalls} tool calls · ${t.inputTokens} in, ${t.outputTokens} out · $${t.dollars.toFixed(4)} · ${t.findings} findings`,
    );
  }
  await appendHistory(saved);
  const past = pastRun(history, { before: date });
  console.log(
    past
      ? `\n${formatComparison(compareRuns(saved, past), `the previous run, ${past[0].date} (${past[0].commit})`)}`
      : "\nNo earlier run to compare.",
  );
  // A Postgres checkpointer keeps its pool open.
  process.exit();
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
