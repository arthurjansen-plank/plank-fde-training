#!/usr/bin/env node
// Runs the fleet: many coding agents, one small task each, from docs/fleet-tasks.md.
//
//   node scripts/fleet.mjs file docs/fleet-tasks.md   file one GitHub issue per task, labeled fleet
//   node scripts/fleet.mjs dispatch --local 6 --cloud 12 [--only F01,F07]
//                                                     start agents in free slots: local first, then cloud
//   node scripts/fleet.mjs status                     one row per task: queued, running, PR, merged, failed
//
// A task is a `## F<n>: <title>` section written by the /brief skill. Its issue's title starts
// with `F<n>:`, so filing again skips the tasks that already have one. Each task works on the
// branch `fleet/<issue>`. The fleet's own state is in .fleet.json (ignored by git); the rest is
// the issues and pull requests on GitHub. parseVerdict reads a /pr-review answer for the queue.

import { randomUUID } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import path, { posix } from "node:path";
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

// ── Dispatch ────────────────────────────────────────────────────────────────────────────────────

export const STATE_FILE = ".fleet.json";
export const MAX_STARTS = 3;
export const branchFor = (issue) => `fleet/${issue}`;

// What one agent is told. The issue holds the brief itself; this says how to work and finish.
export function briefFor({
  issue,
  title,
  lane,
  sessionId,
  version = "unknown",
}) {
  const branch = branchFor(issue);
  const finish =
    lane === "local"
      ? [
          `5. Push: git push -u origin ${branch}.`,
          `6. Open the pull request: gh pr create --base main --head ${branch} --label fleet --title "${title}" --body-file <file>,`,
          "   with the body in the shape of .github/pull_request_template.md: Closes #" +
            issue +
            " under Brief, your plan, and one Session row:",
          `   | Claude Code | ${version} | sonnet | ${sessionId} |`,
        ]
      : [
          `5. Push the branch ${branch} to origin. Don't open a pull request: the dispatcher opens it when the branch appears.`,
        ];
  return [
    `You are one agent in a fleet. Your task is GitHub issue #${issue} (${title}).`,
    `Read it first: gh issue view ${issue}. Its acceptance criteria, constraints and files are the whole job.`,
    "",
    `1. Work on the branch ${branch}${lane === "local" ? " (you are on it)" : ` (create it from main: git checkout -b ${branch})`}.`,
    "2. Write the test the issue names first, run it, and see it fail for the reason the issue gives.",
    "3. Make the change, changing only the files the issue lists under changes:. Then run the test until it passes.",
    `4. Run npm run check until it passes. Make one commit: "[FIX] <what it does> (#${issue})", with a body that says why, ending with "Closes #${issue}".`,
    ...finish,
    "",
    "Follow AGENTS.md. Don't read .env files. If the brief is wrong or the task can't be done in the listed files, stop,",
    "and say why in your last message instead of changing other files.",
  ].join("\n");
}

// The task ids to start this round, with their lanes: local slots fill first, then cloud ones.
// A task starts if it is queued (never started) or its last start failed, MAX_STARTS times at most.
export function plan(tasks, state, { local, cloud }) {
  const entries = Object.values(state);
  const busy = (lane) =>
    entries.filter((e) => e.lane === lane && e.running).length;
  const free = { local: local - busy("local"), cloud: cloud - busy("cloud") };
  const ready = tasks.filter((t) => {
    const e = state[t.issue];
    return !e || (!e.running && !e.done && e.starts < MAX_STARTS);
  });
  const starts = [];
  for (const task of ready) {
    const lane = free.local > 0 ? "local" : free.cloud > 0 ? "cloud" : null;
    if (!lane) break;
    free[lane] -= 1;
    starts.push({ issue: task.issue, lane });
  }
  return starts;
}

// The cloud session's id from `claude --cloud`'s output, or why it didn't start.
export function readCloudStart(output) {
  const text = output.replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, "");
  const url = /https:\/\/claude\.ai\/code\/(session_[\w-]+)/.exec(text);
  if (url) return { ok: true, id: url[1] };
  // The terminal draws this prompt with cursor moves, not spaces: match it with the spaces gone.
  if (/Uploadthisrepository/i.test(text.replace(/\s+/g, "")))
    return {
      ok: false,
      error:
        "the cloud wants to upload the local repository: connect the repo to Claude Code on the web first",
    };
  return {
    ok: false,
    error: `no session link in: ${text.trim().slice(0, 200)}`,
  };
}

// One status row's state for a task, from its fleet entry and its pull request (if any).
export function stateOf(entry, pr, now = Date.now()) {
  if (pr?.state === "MERGED") return "merged";
  if (pr) return `PR #${pr.number} ${pr.ci}`;
  if (!entry) return "queued";
  if (entry.running)
    return `${entry.lane} ${Math.round((now - entry.startedAt) / 60000)}m`;
  if (entry.starts >= MAX_STARTS || entry.exited) return "failed";
  return "queued (retry)";
}

// A CI rollup as one word.
export function ciOf(checks = []) {
  if (checks.length === 0) return "no CI";
  const states = checks.map((c) => c.conclusion || c.state || c.status);
  if (states.some((s) => /FAIL|ERROR|CANCEL|TIMED_OUT/.test(s)))
    return "CI fail";
  if (states.every((s) => /SUCCESS|NEUTRAL|SKIPPED/.test(s))) return "CI pass";
  return "CI pending";
}

function loadState() {
  return existsSync(STATE_FILE)
    ? JSON.parse(readFileSync(STATE_FILE, "utf8"))
    : {};
}

function saveState(state) {
  writeFileSync(STATE_FILE, `${JSON.stringify(state, null, 2)}\n`);
}

const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

// The fleet issues (open ones, or all), as tasks: { issue, id, title }, in F order. Duplicates of
// a task id (closed by hand) are left out by keeping the lowest issue number.
function fleetTasks(issueState = "open") {
  const issues = JSON.parse(
    gh([
      "issue",
      "list",
      "--label",
      LABEL,
      "--state",
      issueState,
      "--limit",
      "200",
      "--json",
      "number,title",
    ]),
  );
  const byId = new Map();
  for (const i of issues.sort((x, y) => x.number - y.number)) {
    const id = /^(F\d+):/.exec(i.title)?.[1];
    if (id && !byId.has(id))
      byId.set(id, { issue: i.number, id, title: i.title });
  }
  return [...byId.values()].sort((x, y) => x.id.localeCompare(y.id));
}

// Every fleet pull request by branch: { number, state, ci, head }.
function fleetPRs() {
  const prs = JSON.parse(
    gh([
      "pr",
      "list",
      "--state",
      "all",
      "--limit",
      "300",
      "--json",
      "number,state,headRefName,headRefOid,statusCheckRollup",
    ]),
  );
  return new Map(
    prs
      .filter((p) => p.headRefName.startsWith("fleet/"))
      .map((p) => [
        p.headRefName,
        {
          number: p.number,
          state: p.state,
          head: p.headRefOid,
          ci: ciOf(p.statusCheckRollup),
        },
      ]),
  );
}

const remoteHas = (branch) =>
  spawnSync("git", ["ls-remote", "--exit-code", "--heads", "origin", branch])
    .status === 0;

function startLocal(task, entry) {
  const dir = path.resolve("..", "workbot-fleet", String(task.issue));
  const branch = branchFor(task.issue);
  if (!existsSync(dir)) {
    const add = spawnSync(
      "git",
      ["worktree", "add", "-B", branch, dir, "origin/main"],
      { encoding: "utf8" },
    );
    if (add.status !== 0) throw new Error(add.stderr.trim());
  }
  mkdirSync(".fleet/logs", { recursive: true });
  const log = openSync(`.fleet/logs/${task.issue}.log`, "a");
  const sessionId = randomUUID();
  const version = spawnSync("claude", ["--version"], { encoding: "utf8" })
    .stdout?.split(" ")[0]
    .trim();
  const brief = briefFor({ ...task, lane: "local", sessionId, version });
  const tools = [
    "Read",
    "Edit",
    "Write",
    "Glob",
    "Grep",
    "Bash(npm ci)",
    "Bash(npm run check)",
    "Bash(npm test:*)",
    "Bash(npx vitest:*)",
    "Bash(git status:*)",
    "Bash(git diff:*)",
    "Bash(git add:*)",
    "Bash(git commit:*)",
    `Bash(git push -u origin ${branch})`,
    "Bash(gh issue view:*)",
    "Bash(gh pr create:*)",
    "Bash(gh pr view:*)",
  ].join(",");
  // npm ci first, in the worktree, then the session; the shell gets the brief through the
  // environment, so no quoting can break it.
  const child = spawn(
    "sh",
    [
      "-c",
      'npm ci --no-audit --no-fund && exec claude -p "$FLEET_BRIEF" --model sonnet --session-id "$FLEET_SESSION" --permission-mode acceptEdits --allowedTools "$FLEET_TOOLS" --strict-mcp-config --mcp-config \'{"mcpServers":{}}\' --output-format json',
    ],
    {
      cwd: dir,
      detached: true,
      stdio: ["ignore", log, log],
      env: {
        ...process.env,
        FLEET_BRIEF: brief,
        FLEET_SESSION: sessionId,
        FLEET_TOOLS: tools,
      },
    },
  );
  child.unref();
  return { ...entry, pid: child.pid, sessionId, dir };
}

function startCloud(task, entry) {
  const brief = briefFor({ ...task, lane: "cloud" });
  // claude --cloud wants a terminal; script gives it one. It prints the session's link and stays
  // attached, so it is stopped after 2 minutes: the session goes on in the cloud.
  const run = spawnSync(
    "script",
    ["-q", "/dev/null", "claude", "--cloud", brief, "--model", "sonnet"],
    {
      encoding: "utf8",
      timeout: 120_000,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  const start = readCloudStart(`${run.stdout ?? ""}${run.stderr ?? ""}`);
  if (!start.ok) throw new Error(start.error);
  return { ...entry, cloudId: start.id };
}

// Opens the pull request for a branch an agent pushed without one (a cloud session never opens it).
function openPR(task, entry) {
  const body = `## Brief\n\nCloses #${task.issue}\n\n## Session\n\n| Agent | Version | Model | Link or id |\n| ----- | ------- | ----- | ---------- |\n| Claude Code | ${entry.lane} | sonnet | ${entry.cloudId ? `https://claude.ai/code/${entry.cloudId}` : entry.sessionId} |\n`;
  gh(
    [
      "pr",
      "create",
      "--base",
      "main",
      "--head",
      branchFor(task.issue),
      "--label",
      LABEL,
      "--title",
      task.title,
      "--body-file",
      "-",
    ],
    body,
  );
}

// One round: refresh what finished, open missing PRs, then fill the free slots.
export function dispatch({ local, cloud, only }) {
  spawnSync("git", ["fetch", "-q", "origin", "main"]);
  const state = loadState();
  const prs = fleetPRs();
  const tasks = fleetTasks().filter((t) => !only || only.includes(t.id));
  for (const task of tasks) {
    const entry = state[task.issue];
    if (!entry) continue;
    const branch = branchFor(task.issue);
    if (prs.has(branch)) {
      Object.assign(entry, { running: false, done: true });
      continue;
    }
    const pushed = remoteHas(branch);
    if (entry.running && entry.lane === "local" && !alive(entry.pid))
      Object.assign(entry, { running: false, exited: !pushed });
    if (pushed && !(entry.running && entry.lane === "local")) {
      try {
        openPR(task, entry);
        Object.assign(entry, { running: false, done: true });
        console.log(`✓ ${task.id} #${task.issue}: opened its PR`);
      } catch (error) {
        console.error(
          `✗ ${task.id} #${task.issue}: PR not opened: ${error.message}`,
        );
      }
    }
  }
  for (const { issue, lane } of plan(tasks, state, { local, cloud })) {
    const task = tasks.find((t) => t.issue === issue);
    const entry = {
      id: task.id,
      issue,
      lane,
      starts: (state[issue]?.starts ?? 0) + 1,
      startedAt: Date.now(),
    };
    try {
      state[issue] = {
        ...(lane === "local"
          ? startLocal(task, entry)
          : startCloud(task, entry)),
        running: true,
      };
      console.log(`▶ ${task.id} #${issue} on ${lane}`);
    } catch (error) {
      state[issue] = { ...entry, running: false, error: error.message };
      console.error(
        `✗ ${task.id} #${issue} on ${lane} (start ${entry.starts}/${MAX_STARTS}): ${error.message}`,
      );
    }
    saveState(state);
  }
  saveState(state);
}

export function status() {
  const state = loadState();
  const prs = fleetPRs();
  const rows = fleetTasks("all").map((t) => {
    const entry = state[t.issue];
    const pr = prs.get(branchFor(t.issue));
    return [
      t.id,
      `#${t.issue}`,
      entry?.lane ?? "-",
      stateOf(entry, pr),
      t.title.replace(/^F\d+: /, "").slice(0, 50),
    ];
  });
  rows.sort((a, b) => a[0].localeCompare(b[0]));
  const widths = [4, 5, 6, 16];
  for (const row of rows)
    console.log(
      row.map((c, i) => (i < 4 ? String(c).padEnd(widths[i]) : c)).join("  "),
    );
  const count = (re) => rows.filter((r) => re.test(r[3])).length;
  console.log(
    `\n${rows.length} tasks: ${count(/^queued/)} queued, ${count(/^(local|cloud) /)} running, ${count(/^PR /)} PRs, ${count(/^merged/)} merged, ${count(/^failed/)} failed`,
  );
}

function flag(args, name) {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? undefined : args[i + 1];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command, ...args] = process.argv.slice(2);
  if (command === "file" && args[0]) file(args[0]);
  else if (command === "dispatch") {
    const local = Number(flag(args, "local") ?? 6);
    const cloud = Number(flag(args, "cloud") ?? 12);
    if (
      !Number.isInteger(local) ||
      !Number.isInteger(cloud) ||
      local < 0 ||
      cloud < 0
    ) {
      console.error("--local and --cloud take whole numbers, 0 or more");
      process.exit(1);
    }
    dispatch({ local, cloud, only: flag(args, "only")?.split(",") });
  } else if (command === "status") status();
  else {
    console.error(
      "Usage: node scripts/fleet.mjs file <tasks.md> | dispatch [--local 6 --cloud 12 --only F01,F02] | status",
    );
    process.exit(1);
  }
}
