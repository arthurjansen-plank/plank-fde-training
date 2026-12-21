# Day 22: A fleet of coding agents

> **Dec 18–21** · PRs [#219](https://github.com/arthurjansen-plank/plank-fde-training/pull/219)–[#278](https://github.com/arthurjansen-plank/plank-fde-training/pull/278) · Linear WB-94 to WB-98
>
> 50 small tasks became 50 GitHub issues. Agents in their own worktrees opened a PR each, and a merge queue reviewed
> them with 4 reviewers, merged the approved ones and checked `main`. All 50 are merged: 43 by the fleet alone, and 7
> by the owner.

**Contents**

1. [What we built](#1-what-we-built)
2. [Briefs and issues (WB-94)](#2-briefs-and-issues-wb-94)
3. [The brief reviewer (WB-95)](#3-the-brief-reviewer-wb-95)
4. [Dispatch (WB-96)](#4-dispatch-wb-96)
5. [The merge queue (WB-97)](#5-the-merge-queue-wb-97)
6. [The run (WB-98)](#6-the-run-wb-98)
7. [Numbers](#7-numbers)
8. [What we learned](#8-what-we-learned)
9. [Open](#9-open)

---

## 1. What we built

| Ticket | What                                                                                               | PRs                              |
| ------ | -------------------------------------------------------------------------------------------------- | -------------------------------- |
| WB-94  | The `/brief` skill, [50 briefs](../fleet/batch-1.md) and `fleet.mjs file`: one issue per brief     | #219                             |
| WB-95  | The `brief-reviewer` agent; `/pr-review` runs 4 reviewers and ends with `Verdict:`                 | #220                             |
| WB-96  | `fleet.mjs dispatch` and `status`: an agent per issue, in its own worktree                         | #222                             |
| WB-97  | `fleet.mjs merge` and `run`: the review, merge and revert loop; then `requeue` and `/linear-fleet` | #224, #235, #239, #276, #278     |
| WB-98  | The run on 50 tasks, and [what it taught us](../fleet.md)                                          | 50 fleet PRs, #277, this journal |

---

## 2. Briefs and issues (WB-94)

- **`/brief`** writes a task an agent can finish alone: one goal, criteria that pass or fail, constraints, the files it
  changes and reads, and the test to write first.
- **50 briefs from a survey of 3 areas:** libraries and routes, CLIs and scripts, and pages and components. A second
  model read them all before any agent started, and found 9 problems, all fixed.
- **`fleet.mjs file`** refuses a brief with a missing field, 2 briefs that change one file, and any file a fleet task may
  not touch (`package.json`, `.env*`, `.github/`, `.claude/`). The first rerun filed 3 duplicates, because GitHub's
  search lags. The script now reads the issues through the REST API.

---

## 3. The brief reviewer (WB-95)

The 4th reviewer reads the issue the PR closes, then the tests, then the code. It reports each criterion as
`[met and tested]`, `[met but untested]` or `[not met]`. `/pr-review`'s last line is exactly `Verdict: approve` or
`Verdict: request changes`, so a script can read it. On #161 it marked 3 of 3 criteria `[met but untested]`, which was
right, in 16 s for $0.24.

---

## 4. Dispatch (WB-96)

- Each open `fleet` issue gets a worktree on `fleet/<issue>` and a headless `claude -p` on Sonnet, with no MCP servers.
- **The security review found 2 high findings.** An agent could read the main checkout's `.env.local`, and the
  dispatcher's whole environment reached the agents. Both are fixed. The agent's tools are scoped to its worktree, the
  env files are denied by absolute path (tested live), and only 9 variables pass to the agent. Only the dispatcher opens
  the PR, after checking that the agent changed nothing outside its brief.
- **The cloud lane never ran.** `claude --cloud` asks to upload the repo, and the owner chose a local-only run.

---

## 5. The merge queue (WB-97)

GitHub's merge queue needs an organization's repo, so `fleet.mjs merge` is our own:

- It reviews up to 6 PRs with green CI in parallel, and comments each review.
- It squash-merges an approved PR only at the commit that was reviewed.
- It checks `main` after the batch: `npm run check`, plus the eval smoke (5 answer cases).
- A real failure, seen twice, reverts the last merge through a PR and reopens its issue.
- A request for changes gets 1 retry session. A second one labels the PR `needs-person`.
- `run` repeats dispatch, merge and status every 2 minutes, then prints the report.

The run found 6 problems in the queue itself, each fixed with a test:

| Problem                                                   | Fix                                                                           |
| --------------------------------------------------------- | ----------------------------------------------------------------------------- |
| A `git fetch` with no time limit froze the run for 70 min | 2 minutes for every `gh` and `git` call                                       |
| Finished agents stayed as zombies and held their slots    | `ps` decides who is alive, and the run reaps its agents                       |
| `main`'s tests only timed out, and the queue reverted F12 | When every failure is a timeout, it's the machine: nothing is reverted (#239) |
| An agent pushed a branch with no commit                   | It counts as a failed start, and the task is retried                          |
| 6 agents running the full check drove the load to 150     | Agents run their own test, lint and typecheck; CI runs the full check         |
| Vercel's deploy limit read as a red CI                    | Only the `check` job is CI (#276)                                             |

The course's 3 ways out of `needs-person` are merge it, push a fix, or close it for a better brief. The 3rd had no
command, so `requeue F07` was added (#235). `/linear-fleet` (#278) now turns open Linear tickets into briefs and issues
in waves, as the next batch's way in.

---

## 6. The run (WB-98)

- **Pilot of 10:** 9 merged alone, and 1 went to a person (F36). The other 40 ran next, with `--local 6`.
- **9 PRs went to a person.** 5 were correct code held up only by `[met but untested]` criteria that no unit test can
  hold, and the owner merged them. 4 had real issues:
  - F49 expected the wrong error string, so its test passed while the feature didn't work;
  - F48's criterion was too narrow for the right fix;
  - F38 announced nothing to a screen reader;
  - F11 was blocked by an older flaw in the database MCP.

  The owner had them fixed, 2 of them by correcting the brief, and the queue then approved and merged them.

- **The reviews caught what CI didn't:** 3 real bugs, and a way to leave the database MCP's read-only transaction. That
  flaw is now WB-104, which is in the next batch.
- [The full write-up](../fleet.md) covers the shapes that worked, the ones that didn't, and what the next 50 should
  look like.

---

## 7. Numbers

| What             | Value                                                            |
| ---------------- | ---------------------------------------------------------------- |
| Tasks merged     | **50 of 50**: 43 by the queue, 7 by the owner                    |
| Start to merge   | median 48 min, p90 107 min                                       |
| Merges per hour  | 0.7, with 70 min stalled on a stuck `git fetch`                  |
| Reverts          | 1, a false one (test timeouts), and the change came back         |
| Retries          | 18 tasks got one                                                 |
| Agent sessions   | 78, **$22.17** in all                                            |
| Day 22's own PRs | 9, branch to merge from 3:52 to 12:23 (WB-96's PR waited 3 days) |
| Tests            | **1,175** (993 on Day 21)                                        |

Measured, not estimated: `node scripts/fleet.mjs report`, the agents' session logs, and `npm run loop -- report`.

---

## 8. What we learned

- **The brief is the contract, and it can be wrong.** In half the PRs that went to a person, the fix was in the brief,
  not the code. A brief that expects the wrong value passes a test for a broken feature.
- **A criterion needs a test, or it blocks.** "Nothing else changed" and "`npm run check` passes" read well, and the
  reviewer can't mark them tested.
- **One laptop is not 6 CI runners.** The fleet's own load caused the timeouts, the false revert and the 30-minute
  check loops.
- **Small, closed tasks run alone.** With one function, one failing test and one file, the work took 1 to 2 minutes of
  agent time and passed the first review.
- **The review is worth its cost.** 4 reviewers caught bugs that green CI let through, and one security flaw older than
  the fleet.

---

## 9. Open

- **The cloud lane** needs the repo connected to Claude Code on the web. Until then, `--cloud 12` can't run.
- **Vercel's daily deploy limit** blocked production deploys for 24 h: the fleet's PRs used it up.
- **WB-104** (one statement only in the database MCP) is running in the fleet's next batch, with WB-99.
- **`brief to merge`** reads 67.7 h because the issues waited 3 days to run. Batch 2 will show the real number.
