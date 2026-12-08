# Day 2: a timed PR loop, tests and Claude Code tooling

Dec 4 · PRs #5–#24

## What we built

- **`npm run loop`** (#5): one script runs branch → check → push → PR →
  Codex review → CI → merge, and times each step.
- **Polish, through the loop** (#6–#11): 404 page, favicon, `robots.txt`,
  page metadata, footer, and a cached Next.js build in CI. Then the timings
  and the approval rules written down (#12).
- **Tests** (#13–#17): Vitest with the `@/` alias, tests for `config` and the
  `SiteHeader`, and `npm test` inside `npm run check`, so CI runs them.
- **Skills**, Claude Code commands that follow the project's patterns:
  - `/component <Name>` (#18): a component from shadcn/ui primitives, with a test.
  - `/api-route <name> [methods]` (#19): Zod schemas, handlers that answer 400,
    and tests.
  - `/pre-deploy` (#20): types, tests, no `console.log`, every variable set.
  - `/pr-review [number]` (#22): runs the review agents and merges their findings.
- **Review agents** (#21): `bug-hunter`, `performance-reviewer` and
  `security-reviewer`, one angle each.
- **A hook** (#23): Prettier formats every file Claude Code edits.

## How fast is the loop?

Each PR is timed from branch to merge. The course target is 6 minutes per PR
(10 PRs an hour).

**By hand**: I typed every command myself.

| PR  | Change                 | Time  |
| --- | ---------------------- | ----- |
| #1  | Health endpoint        | 15:47 |
| #2  | Environment and commit | 5:11  |
| #3  | Landing page           | 3:30  |
| #4  | Environment badge      | 6:31  |
|     | **Average**            | 7:45  |

These times start at the first commit (the branch time wasn't logged), so the
real times are a little longer.

**With Claude Code**: it ran the whole loop with `npm run loop`, after my go-ahead.

| PR  | Change               | Time |
| --- | -------------------- | ---- |
| #6  | 404 page             | 0:55 |
| #7  | Favicon              | 0:57 |
| #8  | robots.txt           | 1:10 |
| #9  | Page metadata        | 0:50 |
| #10 | Footer               | 0:58 |
| #11 | Build cache in CI    | 1:07 |
|     | **Average (#6–#10)** | 0:58 |

#8 ran `ship` twice because the session restarted. All of these were small
changes, so most of the gain is in the steps around the code.

Average time per step for #6–#10, from `npm run loop -- report`:

| Step   | What happens                                | Time |
| ------ | ------------------------------------------- | ---- |
| check  | lint, format, types and build on my machine | 0:05 |
| push   | send the branch to GitHub                   | 0:02 |
| pr     | open the pull request                       | 0:04 |
| review | Codex reviews the diff                      | 0:09 |
| ci     | wait for GitHub Actions and Vercel          | 0:17 |
| merge  | merge, delete the branch, back to `main`    | 0:07 |
| coding | writing the change, outside the steps above | 0:14 |

Every step was already fast. The slowest one, `ci`, is the wait for GitHub
Actions (about 20 to 30 seconds a run) and the Vercel deploy.

**What made it faster**

- **One script, not seven commands.** `npm run loop` runs every step, so no
  time goes to typing commands or remembering the next one.
- **Problems caught early.** `npm run check` runs before the push and the
  Codex review before the merge, so CI rarely fails and nothing is done twice.
- **A cached build in CI (#11).** CI keeps `.next/cache` between runs, so
  `next build` doesn't start from scratch. A PR can only read the cache saved
  by `main`, so the gain starts from the PR after #11.

## What we learned

- **The gain is around the code, not in it.** The changes were small; the
  time went to typing commands and remembering the next one. One script
  removed that: about 8× faster per PR.
- **Catch problems before the push.** `npm run check` runs locally and Codex
  reviews before the merge, so CI rarely fails and nothing runs twice.
- **Approval rules belong in writing.** Claude asks before every commit and
  merges only an approved PR; `AGENTS.md` says so (#12).
- **A test must be able to fail.** Every skill ends by breaking one value the
  test checks, watching it fail, and restoring it. A test that never fails
  proves nothing.
- **Write the pattern down once.** A skill turns "how we make an API route"
  into steps Claude follows the same way every time, so new code matches old.
- **Reviews work better split by angle.** Three narrow reviewers (bugs,
  speed, security) find more than one broad one, and `/pr-review` merges
  their answers by severity.
- **Let tools fix what humans argue about.** The Prettier hook ends format
  discussions and keeps `format:check` green.
- **Repeated query keys are easy to lose.** `Object.fromEntries` keeps only
  the last `?tag=`; the `/api-route` skill reads every value (#19).

## Open

- Nothing blocking. The loop, skills and agents are used from Day 3 on.
