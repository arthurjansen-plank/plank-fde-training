---
description: "Turn open WorkBot Linear tickets into fleet work - write one agent-sized brief (the /brief shape) per unblocked sub-issue in docs/fleet-tasks.md, do the setup a fleet task may not (package.json, env), file each brief as a GitHub issue labeled fleet and link it on its sub-issue, then run the fleet and close each sub-issue, then the ticket, as their issues merge. Use for /linear-fleet [WB-n ...], or when asked to make GitHub issues from Linear tickets for the agents."
---

<!-- Written by scripts/sync-commands.mjs from .claude/skills/linear-fleet/SKILL.md. Edit the skill, then run npm run sync:commands. -->

# /linear-fleet [WB-n ...]

A Linear ticket is one deliverable; its sub-issues (from `/linear-issue`) are
the pieces of work, up to 2 hours each. The fleet's agents need a brief per
piece: one goal, 1 to 3 files, a test that decides it, offline. This skill
writes those briefs, files each as a GitHub issue linked to its sub-issue, and
hands them to the fleet.

The last task number: !`cat docs/fleet/batch-*.md docs/fleet-tasks.md 2>/dev/null | grep -o "^## F[0-9]*" | sort -t F -k2 -n | tail -1`.
Open fleet issues: !`gh issue list --label fleet --state open --json number --jq length 2>/dev/null`.

## 1. Pick the tickets

- `$ARGUMENTS` names tickets (`WB-99 WB-104`): take those.
- Empty: list team **WB**'s tickets in **Todo** (`list_issues`) and take the
  latest day's.
- Skip a ticket that is **blocked** by one not yet Done (`get_issue` with its
  relations): the fleet has no order between tasks, so a ticket goes in only
  once what it builds on is merged. Name the skipped ones and why; run this
  skill again after the wave merges.
- Skip a ticket with nothing for an agent to code: a journal, a retrospective,
  a run that costs real tokens. It stays for a person.

## 2. One brief per sub-issue

Read the ticket and its sub-issues (`get_issue`, then `list_issues` with
`parentId`), its section in `docs/backlog/week-<n>.md`, the notes it names in `brain/`,
and the code it touches. Then read `.claude/skills/brief/SKILL.md` and follow
its rules for every brief: a real gap seen in the code, agent-sized, the exact
section shape, the test first.

- **A sub-issue becomes one brief**, with the sub-issue's criteria as the
  brief's. A sub-issue too big for one agent becomes 2 briefs; say so, and
  link both to it. A sub-issue an agent can't do (a live run, a decision,
  setup) stays for the person or goes to step 3.
- **A ticket without sub-issues** (written before they existed) is split into
  briefs as before, each brief one piece of the ticket.
- Skip a sub-issue blocked by one not yet Done: it goes in the next wave.

- **Cover every criterion.** Each acceptance criterion of the ticket goes to a
  brief, to the setup (step 3), or to the person (a live run, a screenshot, a
  decision). Keep the map: you report it, and you close the ticket with it.
- **No two briefs change one file**, across this whole batch. Docs that every
  piece would touch (`README.md`, `AGENTS.md`, `docs/architecture.md`) go to
  one brief, the last of the ticket.
- **Parts of one ticket that depend on each other** can't run together. Split
  the ticket into waves: file the first part now, the rest after it merges.
- Number on from the last task (above). The Goal's last sentence is
  `Part of WB-<n>: <sub-issue title>.`, with the sub-issue's id (the ticket's,
  for a ticket without sub-issues). The id goes in the brief and the issue,
  never in the code the agent writes.
- Append the briefs to `docs/fleet-tasks.md` (the open batch). If that file
  still holds a finished batch, move it to `docs/fleet/batch-<n>.md` first.

## 3. Setup: what a fleet task may not change

A fleet task never changes `package.json`, `.env*`, `.github/`, `.claude/`,
`.codex/`, `.opencode/`, `.mcp.json` or `opencode.jsonc`; the fleet script
refuses it. When a ticket needs one of them (a package, an npm script, a new
variable in `.env.example`), do it first, as one ordinary PR
(`npm run loop -- start feature-<ticket>-setup`), and merge it before filing:
the agents' worktrees start from `main`. Never read or write a real `.env` file.

## 4. Show the plan, then file

Show one table per ticket: each brief (`F<n> · title · changes`), the setup,
and the criteria left to the person. File only with the owner's OK, unless
their request already gave it.

- `node scripts/fleet.mjs file docs/fleet-tasks.md`: one issue per brief,
  labeled `fleet`. It refuses a brief with a missing field or 2 briefs that
  change one file; fix the brief and run it again (it skips what it filed).
- In Linear, link each GitHub issue on its sub-issue (`save_issue` with
  `links`), and set the sub-issue and its ticket **In Progress**. Linear gets
  status, links and ticked criteria only.
- Commit the briefs (`[DOCS] Brief WB-<n> for the fleet (WB-<n>)`) and merge
  them, so the briefs on `main` match the issues.

## 5. Run the fleet

`node scripts/fleet.mjs run --local 6 --cloud 12 --batch 6`, in the
background. Use `--cloud 0` while the repo is not connected to Claude Code on
the web (owner's choice, Day 22). Check `node scripts/fleet.mjs status` while
it runs, and only `status`: a second dispatcher would fight the first.

A PR labeled `needs-person` is the owner's: the 3 ways out are in `AGENTS.md`
(merge, push a fix and remove the label, or a better brief and `requeue`).

## 6. Close each sub-issue, then the ticket

- When a sub-issue's GitHub issues are merged, tick its criteria that a merged
  test proved and set it **Done**, with its PRs linked.
- When every sub-issue is Done, do the person's criteria (the live run, the
  check against `next dev`), tick the ticket's criteria in Linear and in its
  `docs/backlog/week-<n>.md`, and set the ticket **Done**.
- File the next wave: the sub-issues and tickets that were blocked (step 1).

## 7. Hand back

One line per sub-issue, `WB-<n> · <brief> · <issue>`, grouped under its
ticket with `left for a person: <…>`, then the board's last line.
