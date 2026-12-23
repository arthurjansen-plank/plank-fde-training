// One agent or several? Asks the golden answer cases of each design:
//   npm run compare:agents                 (every answer case)
//   npm run compare:agents -- --only <id>  (one case)
// The analyst with its specialists as it is (research route, specialists on
// the read route), then one agent with the same tools on each. The judge
// route scores each report against the case's criteria. Prints a line per
// report as it comes, then the table: score, dollars and seconds per question,
// the means and the detectable change. Run on the production routes with an
// empty ROUTES. Thin wrapper around src/lib/compare-agents.ts.

import { parseArgs } from "node:util";

import {
  answerCases,
  DESIGNS,
  formatTable,
  researchers,
  type Row,
} from "@/lib/compare-agents";
import { config } from "@/lib/config";
import { judge, loadGolden } from "@/lib/eval";
import { modelFor } from "@/lib/routing";
import { withTrace } from "@/lib/tracing";

const TENANT = "compare-agents";

async function main() {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: { only: { type: "string" } },
  });
  const all = answerCases(await loadGolden());
  const cases = values.only ? all.filter((c) => c.id === values.only) : all;
  if (cases.length === 0) {
    throw new Error(
      `--only must name an answer case: ${all.map((c) => c.id).join(", ")}.`,
    );
  }
  const research = researchers(
    { large: modelFor("research"), small: modelFor("read") },
    { braveSearchKey: config.braveSearchKey },
  );
  const judgeModel = modelFor("judge");
  console.log(
    `${cases.length} answer cases × ${DESIGNS.length} designs; web search ${config.braveSearchKey ? "on" : "off (no BRAVE_SEARCH_KEY)"}.\n`,
  );

  // A failed run is logged and left out, so one error never loses the rest.
  const rows: Row[] = [];
  const failed: string[] = [];
  for (const golden of cases) {
    for (const design of DESIGNS) {
      try {
        const started = performance.now();
        const { report, dollars } = await withTrace(
          { tenant: TENANT, name: design },
          () => research[design](golden.question),
        );
        const seconds = (performance.now() - started) / 1000;
        const { score, reason } = await withTrace(
          { tenant: TENANT, name: "judge" },
          () => judge(golden, report, judgeModel),
        );
        rows.push({ id: golden.id, design, score, dollars, seconds });
        console.log(
          `${golden.id} · ${design}: ${score.toFixed(2)} · $${dollars.toFixed(4)} · ${seconds.toFixed(0)} s · ${reason}`,
        );
      } catch (error) {
        failed.push(`${golden.id} · ${design}`);
        console.error(
          `${golden.id} · ${design}: failed, ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
  }
  if (rows.length === 0) throw new Error("Every run failed.");
  console.log(`\n${formatTable(rows)}`);
  if (failed.length > 0) {
    console.log(`\nLeft out, failed: ${failed.join("; ")}.`);
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
