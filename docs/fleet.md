# The fleet, batch 1: what 50 agent tasks taught us

Day 22 ran a fleet of coding agents on 50 small tasks (`docs/fleet/batch-1.md`, issues #166–#215). Each task got its
own worktree and a headless Claude Code session on Sonnet. A merge queue reviewed each PR with 4 reviewers and merged
the approved ones, and the queue checked `main` after every batch. All 50 are merged. This page has the numbers, the
task shapes that worked and failed, and what the next batch should look like.

## Numbers

From `node scripts/fleet.mjs report`, the agents' session logs and the PRs:

| What                      | Value                                                                         |
| ------------------------- | ----------------------------------------------------------------------------- |
| Tasks merged              | **50 of 50**: 43 by the queue alone, 7 by the owner after `needs-person`      |
| Pilot                     | 10 tasks: 9 merged alone, 1 left to a person (F36)                            |
| Merges per hour           | 0.7, from the first start to the last merge, with about 70 min stalled        |
| Start to merge            | median **48 min**, p90 107 min                                                |
| Brief to merge            | median 67.7 h, p90 68.3 h: the issues were filed on Dec 18 and run on Dec 21  |
| Reverts                   | 1 (F12), a false one: `main`'s tests only timed out, and the change came back |
| Tasks that needed a retry | 18 of 50                                                                      |
| One review, no retry      | 38 of 50 PRs                                                                  |
| Agent sessions            | 78 (first runs and retries), **$22.17** in all, median 1.1 min each           |
| Tests                     | 993 → 1,175                                                                   |

The cloud lane never ran: the repo isn't connected to Claude Code on the web, and the owner chose not to upload it, so
every task ran locally (`--local 6 --cloud 0`).

## What worked

- **A library function with a named failing test**: a bad date that crashed (F01), a rate limit of zero (F02), a
  tool value JSON couldn't write (F03), a split that named one version twice (F08). The agent wrote the test, saw it fail, fixed one
  file, and the first review approved it. Most took 1 to 2 minutes of agent time.
- **A CLI flag that must refuse a bad value** (F15, F20, F23), when the brief named the exported function to
  test, not the program's exit.
- **Briefs a second model read first.** The 9 the spec review fixed before the run (F05 and others) passed without a
  person.

## What didn't, with its issue

| Shape                                                                           | Tasks                  | What happened                                                                                           |
| ------------------------------------------------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------- |
| A criterion no unit test can hold ("classes unchanged", "only `role` is added") | F36 (#201), F38 (#203) | Marked `[met but untested]`, so every review asked for changes on correct code                          |
| "`npm run check` passes" listed as a criterion                                  | most tasks             | Some reviewers counted it untested; it's a gate CI holds, not a test                                    |
| A brief that expected the wrong value                                           | F49 (#214)             | It expected "HTTP error: 429"; the route sends "Too many requests". The test passed, the feature didn't |
| A criterion too narrow for the right fix                                        | F48 (#213)             | Showing why a long question failed broke "any other body gives…"; the brief had to change               |
| "Importing the file runs nothing"                                               | F21 (#186), F27 (#192) | True in the code, but hard to test from inside the test runner                                          |
| A finding older than the task, outside its files                                | F11 (#176)             | A real flaw in the database MCP (now WB-104) blocked a correct PR                                       |
| Accessibility on a loading skeleton                                             | F36, F38               | A `status` region with only an `aria-label` announces nothing; 2 reviews to get there                   |

What we learned about the machine, not the tasks:

- **6 agents running the full `npm run check` overloaded one laptop**, to a load of 50 to 150. Tests timed out, agents
  retried the check for 30 minutes, and one timeout reverted F12. Agents now run only their own test, lint and
  typecheck, and CI runs the full check.
- **A stuck `git fetch` froze the run for 70 minutes**, and finished agents left zombie processes that held their slots.
  Every `gh` and `git` call now has 2 minutes, and `ps` decides whether an agent is still alive.
- **Vercel's daily deploy limit** failed every preview after about 100 deploys. Only the `check` job counts as CI now.

## The next 50

- **Every criterion names its test**, as `test file: "test name"`. No criterion says something stays the same, and
  `npm run check` isn't a criterion: CI holds it.
- **Check the brief's values against the code.** Read the route's real body, the real message and the real model id
  before writing the expected value. A second model reads the briefs before filing, as in batch 1.
- **Name the exported function to test**, never the program's exit or its import guard.
- **One wave per dependency.** Tasks that build on each other go in order: `/linear-fleet` files a ticket only once the
  tickets it builds on are merged.
- **Setup first.** A package, an npm script or an env variable is a person's PR before any task needs it.
- **Accessibility tasks say what is announced** (text inside the region), not which attribute to add.
