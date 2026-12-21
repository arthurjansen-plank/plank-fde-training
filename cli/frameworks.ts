// Runs the research agent on LangGraph.js, the Claude Agent SDK and the OpenAI
// Agents SDK over the topics in content/eval/topics.json, on Haiku:
//   npm run frameworks
//   npm run frameworks -- --only langgraph      (one framework)
//   npm run frameworks -- --topic vpn           (one topic)
//   npm run frameworks -- --topic vpn --thread t1   (LangGraph's thread)
// Prints a row per run, then the totals, and writes each run's report to
// .data/frameworks/. Thin wrapper around src/lib/frameworks/.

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
import { checkpointerFor, runLangGraph } from "@/lib/frameworks/langgraph";
import { runOpenAI } from "@/lib/frameworks/openai";
import type { ResearchResult } from "@/lib/frameworks/researcher";
import { loadTopics } from "@/lib/frameworks/topics";
import { chatModel } from "@/lib/web-chat";

const MODEL = "claude-haiku-5-5";

const report = (result: ResearchResult) =>
  [
    `# ${result.framework}: ${result.topic}`,
    result.report,
    "## Findings",
    result.findings.map((f) => `- ${f.text} (${f.source})`).join("\n"),
  ].join("\n\n") + "\n";

async function main() {
  const args = await parseFrameworkArgs(process.argv.slice(2));
  const topics = (await loadTopics()).filter(
    (t) => args.topic === undefined || t.id === args.topic,
  );
  const model = chatModel({ provider: "anthropic", model: MODEL });
  // The type allows a model's id; chatModel always gives the model itself.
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
          throw new Error(
            `${error instanceof Error ? error.message : String(error)} ($${run.dollars.toFixed(4)} spent)`,
          );
        }
        const file = reportPath(result);
        await mkdir(path.dirname(file), { recursive: true });
        await writeFile(file, report(result));
        results.push(result);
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
  // A Postgres checkpointer keeps its pool open.
  process.exit();
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
