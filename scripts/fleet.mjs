#!/usr/bin/env node
// Runs the fleet: many coding agents, one small task each, from docs/fleet-tasks.md.
//
//   node scripts/fleet.mjs file docs/fleet-tasks.md   file one GitHub issue per task, labeled fleet
//
// parseVerdict reads the last line of a /pr-review answer, for the merge queue.
//
// A task is a `## F<n>: <title>` section written by the /brief skill. Its issue's title starts
// with `F<n>:`, so filing again skips the tasks that already have one.

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { posix } from "node:path";
import { fileURLToPath } from "node:url";

export const LABEL = "fleet";
export const FIELDS = [
  "Goal",
  "Acceptance criteria",
  "Constraints",
  "Related code and docs",
  "Test",
];

// Files no fleet task may change: secrets, CI, and the agents' own policy and tools.
const PROTECTED =
  /^(\.env|\.github\/|\.claude\/|\.codex\/|\.opencode\/|opencode\.jsonc$|\.mcp\.json$|package(-lock)?\.json$)/;

// Every task in the file, in order. A task missing a field, a criterion or a file it changes is
// refused with its id, so a half-written brief never reaches an agent.
export function parseTasks(markdown) {
  const sections = markdown
    .replace(/\r\n/g, "\n")
    .split(/^(?=## )/m)
    .filter((s) => s.startsWith("## "));
  return sections.map((section) => {
    const heading = /^## (F\d+): (.+)$/m.exec(section);
    if (!heading)
      throw new Error(`Not a task heading: ${section.split("\n")[0]}`);
    const [, id, title] = heading;
    const body = section.slice(heading[0].length).trim();
    for (const field of FIELDS) {
      if (!new RegExp(`^### ${field}$`, "m").test(body))
        throw new Error(`${id}: missing "### ${field}"`);
    }
    // One path per line, exactly: a line with a second path would hide it from the overlap check.
    const files = (kind) => [
      ...new Set(
        [...body.matchAll(new RegExp(`^- ${kind}:(.*)$`, "gm"))].map((m) => {
          const path = /^ `([^`]+)`$/.exec(m[1])?.[1];
          if (!path)
            throw new Error(`${id}: write one \`path\` per "- ${kind}:" line`);
          return posix.normalize(path);
        }),
      ),
    ];
    const task = {
      id,
      title: title.trim(),
      body,
      changes: files("changes"),
      reads: files("reads"),
    };
    if (task.changes.length === 0)
      throw new Error(`${id}: no "- changes:" file`);
    const locked = task.changes.find((f) => PROTECTED.test(f));
    if (locked) throw new Error(`${id}: a fleet task may not change ${locked}`);
    if (!/^- \[ \] /m.test(body))
      throw new Error(`${id}: no acceptance criterion`);
    return task;
  });
}

// Each file more than one task changes, with the tasks: two tasks on one file are two PRs that
// conflict.
export function overlaps(tasks) {
  const owners = new Map();
  for (const task of tasks) {
    for (const file of task.changes) {
      owners.set(file, [...(owners.get(file) ?? []), task.id]);
    }
  }
  return [...owners]
    .filter(([, ids]) => ids.length > 1)
    .map(([file, ids]) => ({ file, ids }));
}

// The verdict on the last line of a /pr-review answer. Anything but an exact approve line, a
// missing line included, is a request for changes: the queue never merges on a doubt.
export function parseVerdict(review) {
  const last = review.trim().split("\n").at(-1)?.trim();
  return last === "Verdict: approve" ? "approve" : "request changes";
}

export const issueTitle = (task) => `${task.id}: ${task.title}`;

// The tasks that have no issue yet, judged by the `F<n>:` at the start of the existing titles.
export function unfiled(tasks, existingTitles) {
  const filed = new Set(
    existingTitles.map((t) => /^(F\d+):/.exec(t)?.[1]).filter(Boolean),
  );
  return tasks.filter((task) => !filed.has(task.id));
}

function gh(args, input) {
  const result = spawnSync("gh", args, { encoding: "utf8", input });
  if (result.status !== 0)
    throw new Error(`gh ${args[0]} ${args[1]}: ${result.stderr.trim()}`);
  return result.stdout.trim();
}

function file(path) {
  const tasks = parseTasks(readFileSync(path, "utf8"));
  const clashes = overlaps(tasks);
  if (clashes.length > 0) {
    for (const { file, ids } of clashes)
      console.error(`✗ ${file} is changed by ${ids.join(", ")}`);
    process.exit(1);
  }
  gh([
    "label",
    "create",
    LABEL,
    "--force",
    "--color",
    "5319e7",
    "--description",
    "A task for the agent fleet",
  ]);
  // The fleet issues' titles, open or closed, from the REST API: `gh issue list --label` goes
  // through search, which lags behind issues filed seconds ago, and filing twice made duplicates.
  // Pull requests come back from this endpoint too; they don't count.
  const existing = gh([
    "api",
    "--paginate",
    `repos/{owner}/{repo}/issues?state=all&labels=${LABEL}&per_page=100`,
    "--jq",
    ".[] | select(.pull_request == null) | .title",
  ]).split("\n");
  const todo = unfiled(tasks, existing);
  for (const task of todo) {
    const url = gh(
      [
        "issue",
        "create",
        "--title",
        issueTitle(task),
        "--label",
        LABEL,
        "--body-file",
        "-",
      ],
      task.body,
    );
    console.log(`✓ ${task.id} ${url}`);
  }
  console.log(
    `Filed ${todo.length}; ${tasks.length - todo.length} already had an issue.`,
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command, arg] = process.argv.slice(2);
  if (command === "file" && arg) file(arg);
  else {
    console.error("Usage: node scripts/fleet.mjs file <tasks.md>");
    process.exit(1);
  }
}
