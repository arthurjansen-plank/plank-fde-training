#!/usr/bin/env node
// Times the pull request loop, from creating the branch to merging it.
//
//   npm run loop -- start <branch>   create the branch and start the clock
//   (write the code and commit it)
//   npm run loop -- ship             check, push, open the PR, Codex review
//   npm run loop -- merge            wait for CI and Vercel, merge, back to main
//   npm run loop -- report           time per step for every loop, and the slowest
//
// Each step is logged to .loop/log.jsonl (gitignored). Running `ship` again
// after a fix is fine: repeated steps add up, so rework shows in the report.

import { spawnSync } from "node:child_process";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const TARGET_MS = 6 * 60 * 1000; // 10 merged PRs an hour
const DIR = ".loop";
const LOG = join(DIR, "log.jsonl");
const CURRENT = join(DIR, "current.json");
const STEPS = ["check", "push", "pr", "review", "ci", "merge"];

function fail(message) {
  console.error(`\n✗ ${message}`);
  process.exit(1);
}

function run(command, args, options = {}) {
  return spawnSync(command, args, { stdio: "inherit", ...options });
}

function capture(command, args) {
  const result = spawnSync(command, args, { encoding: "utf8" });
  return { ok: result.status === 0, out: (result.stdout ?? "").trim() };
}

function currentLoop() {
  if (!existsSync(CURRENT)) {
    fail("No loop running. Start one with: npm run loop -- start <branch>");
  }
  return JSON.parse(readFileSync(CURRENT, "utf8"));
}

function log(event) {
  mkdirSync(DIR, { recursive: true });
  appendFileSync(LOG, `${JSON.stringify(event)}\n`);
}

function format(ms) {
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

// Runs one timed step. Stops the script if it fails, after logging it.
function step(loop, name, action) {
  console.log(`\n▶ ${name}`);
  const start = Date.now();
  const ok = action();
  const end = Date.now();
  log({ loop: loop.id, branch: loop.branch, step: name, start, end, ok });
  console.log(`${ok ? "✓" : "✗"} ${name} ${format(end - start)}`);
  if (!ok) fail(`${name} failed. Fix it, commit, and run the command again.`);
}

function codexCompanion() {
  const root = join(homedir(), ".claude/plugins/cache/openai-codex/codex");
  if (!existsSync(root)) return null;
  const version = readdirSync(root).sort().at(-1);
  const path = join(root, version, "scripts/codex-companion.mjs");
  return existsSync(path) ? path : null;
}

function start(branch) {
  if (!branch) fail("Give the branch a name: npm run loop -- start <branch>");
  if (existsSync(CURRENT)) {
    const loop = JSON.parse(readFileSync(CURRENT, "utf8"));
    fail(`Loop for ${loop.branch} is still open. Merge it first.`);
  }
  if (capture("git", ["status", "--porcelain"]).out) {
    fail("Commit or stash your changes first.");
  }
  if (run("git", ["switch", "main"]).status !== 0) fail("git switch failed.");
  run("git", ["pull", "--ff-only"]);
  if (run("git", ["switch", "-c", branch]).status !== 0) {
    fail("Could not create the branch.");
  }
  const loop = { id: `${branch}@${Date.now()}`, branch, start: Date.now() };
  mkdirSync(DIR, { recursive: true });
  writeFileSync(CURRENT, JSON.stringify(loop));
  log({
    loop: loop.id,
    branch,
    step: "start",
    start: loop.start,
    end: loop.start,
    ok: true,
  });
  console.log(
    `\n⏱  Clock started for ${branch}. Code, commit, then: npm run loop -- ship`,
  );
}

function ship() {
  const loop = currentLoop();
  if (capture("git", ["status", "--porcelain"]).out) {
    fail("You have uncommitted changes. Commit them first.");
  }
  if (!capture("git", ["log", "--oneline", "main..HEAD"]).out) {
    fail("No commits on this branch yet.");
  }

  step(loop, "check", () => run("npm", ["run", "check"]).status === 0);
  step(
    loop,
    "push",
    () => run("git", ["push", "-u", "origin", "HEAD"]).status === 0,
  );
  step(loop, "pr", () => {
    if (capture("gh", ["pr", "view", "--json", "number"]).ok) return true;
    return run("gh", ["pr", "create", "--fill"]).status === 0;
  });
  const companion = codexCompanion();
  if (companion) {
    step(
      loop,
      "review",
      () => run("node", [companion, "review", ""]).status === 0,
    );
  } else {
    console.log("\n(Codex plugin not found: skipping the review step.)");
  }
  console.log(
    `\n⏱  ${format(Date.now() - loop.start)} so far. Read the review, then: npm run loop -- merge`,
  );
}

// Waits until GitHub has registered the PR's checks, then watches them.
function waitForChecks() {
  for (let tries = 0; tries < 30; tries++) {
    const checks = capture("gh", [
      "pr",
      "checks",
      "--json",
      "name",
      "--jq",
      "length",
    ]);
    if (Number(checks.out) > 0) break;
    spawnSync("sleep", ["2"]);
  }
  return (
    run("gh", ["pr", "checks", "--watch", "--fail-fast", "--interval", "5"])
      .status === 0
  );
}

function merge() {
  const loop = currentLoop();
  step(loop, "ci", waitForChecks);
  step(loop, "merge", () => {
    if (run("gh", ["pr", "merge", "--merge", "--delete-branch"]).status !== 0)
      return false;
    run("git", ["switch", "main"]);
    return run("git", ["pull", "--ff-only"]).status === 0;
  });
  rmSync(CURRENT);
  const total = Date.now() - loop.start;
  const verdict = total <= TARGET_MS ? "✓ within" : "✗ over";
  console.log(
    `\n⏱  ${loop.branch}: ${format(total)} from branch to merge (${verdict} the 6:00 target)`,
  );
}

function report() {
  if (!existsSync(LOG)) fail("Nothing logged yet.");
  const events = readFileSync(LOG, "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  const loops = new Map();
  for (const event of events) {
    if (!loops.has(event.loop))
      loops.set(event.loop, { branch: event.branch, events: [] });
    loops.get(event.loop).events.push(event);
  }

  const columns = [...STEPS, "coding", "total"];
  const rows = [];
  for (const { branch, events: list } of loops.values()) {
    const merged = list.find((event) => event.step === "merge" && event.ok);
    if (!merged) continue; // still open or abandoned
    const begin =
      list.find((event) => event.step === "start")?.start ?? list[0].start;
    const row = { branch, total: merged.end - begin, rounds: 0 };
    for (const name of STEPS) {
      const runs = list.filter((event) => event.step === name);
      row[name] = runs.reduce((sum, event) => sum + event.end - event.start, 0);
      if (name === "check") row.rounds = runs.length;
    }
    // Time not spent inside a step: writing code, reading the review, fixing.
    row.coding = row.total - STEPS.reduce((sum, name) => sum + row[name], 0);
    rows.push(row);
  }
  if (rows.length === 0) fail("No merged loops yet.");

  const pad = (text, width) => String(text).padEnd(width);
  const header = [
    "branch".padEnd(28),
    ...columns.map((name) => pad(name, 8)),
    "rounds",
  ];
  console.log(header.join(" "));
  for (const row of rows) {
    const cells = columns.map((name) => pad(format(row[name]), 8));
    const flag = row.total <= TARGET_MS ? "" : " ✗";
    console.log(
      [pad(row.branch.slice(0, 28), 28), ...cells, `${row.rounds}${flag}`].join(
        " ",
      ),
    );
  }

  const average = (name) =>
    rows.reduce((sum, row) => sum + row[name], 0) / rows.length;
  console.log(
    [
      pad("average", 28),
      ...columns.map((name) => pad(format(average(name)), 8)),
    ].join(" "),
  );

  const slowest = [...STEPS, "coding"].sort(
    (a, b) => average(b) - average(a),
  )[0];
  const met = rows.filter((row) => row.total <= TARGET_MS).length;
  console.log(`\n${met}/${rows.length} loops within 6:00 (10 PRs an hour).`);
  console.log(
    `Slowest step on average: ${slowest} (${format(average(slowest))}).`,
  );
}

const [command, argument] = process.argv.slice(2);
const commands = { start: () => start(argument), ship, merge, report };
if (!commands[command]) {
  fail("Usage: npm run loop -- start <branch> | ship | merge | report");
}
commands[command]();
