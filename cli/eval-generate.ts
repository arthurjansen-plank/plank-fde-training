// Candidate cases for an eval, for a person to review before any is kept:
//   npm run eval:generate -- --task chat --count 10      a case per customer document
//   npm run eval:generate -- --task triage --count 18    real requests, labeled
//   npm run eval:generate -- --task extract --count 12   invented documents and records
// Writes content/eval/candidates/<task>.json (git ignores the folder); a kept
// case is copied into its eval file by hand, with its source. The calls are
// in /admin/traces under "eval".

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { query } from "@/lib/db";
import {
  CANDIDATES_DIR,
  chatCandidates,
  extractCandidates,
  RequestRow,
  triageCandidates,
} from "@/lib/eval-generate";
import { customerSections } from "@/lib/knowledge-tools";
import { getDocument, listDocuments } from "@/lib/knowledge";
import { modelFor } from "@/lib/routing";
import { withTrace } from "@/lib/tracing";

const TASKS = ["chat", "triage", "extract"] as const;
type Task = (typeof TASKS)[number];
const TENANT = "eval";

// --task and --count, checked: a whole number from 1 to 50.
export function parseGenerateArgs(args: string[]): {
  task: Task;
  count: number;
} {
  const { values } = parseArgs({
    args,
    options: { task: { type: "string" }, count: { type: "string" } },
  });
  const task = TASKS.find((t) => t === values.task);
  if (!task) throw new Error(`--task is one of ${TASKS.join(", ")}.`);
  const count = Number(values.count);
  if (!Number.isInteger(count) || count < 1 || count > 50)
    throw new Error("--count is a whole number from 1 to 50.");
  return { task, count };
}

async function generate(task: Task, count: number): Promise<unknown[]> {
  const model = modelFor("generate");
  if (task === "chat") {
    const docs = await Promise.all(
      (await listDocuments(customerSections)).map((d) => getDocument(d.path)),
    );
    return withTrace({ tenant: TENANT, name: "generate" }, () =>
      chatCandidates(
        docs.filter((d) => d !== null),
        count,
        model,
      ),
    );
  }
  if (task === "triage") {
    const rows = await query(
      `SELECT id::text, title, details, team, priority FROM requests
       ORDER BY created_at DESC, seq DESC LIMIT 500`,
    );
    return triageCandidates(
      rows.map((row) => RequestRow.parse(row)),
      count,
    );
  }
  const docs = await withTrace({ tenant: TENANT, name: "generate" }, () =>
    extractCandidates(count, model),
  );
  const dir = path.join(CANDIDATES_DIR, "documents");
  await mkdir(dir, { recursive: true });
  await Promise.all(
    docs.map((doc) => writeFile(path.join(dir, doc.file), doc.html)),
  );
  return docs.map(({ file, kind, source, smoke, fields }) => ({
    file,
    kind,
    source,
    smoke,
    fields,
  }));
}

async function main() {
  const { task, count } = parseGenerateArgs(process.argv.slice(2));
  const cases = await generate(task, count);
  await mkdir(CANDIDATES_DIR, { recursive: true });
  const file = path.join(CANDIDATES_DIR, `${task}.json`);
  await writeFile(file, `${JSON.stringify({ cases }, null, 2)}\n`);
  console.log(
    `Wrote ${cases.length} candidates to ${file}. Review each before copying it into its eval file.`,
  );
  // The database connection would keep the process alive.
  process.exit(0);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
