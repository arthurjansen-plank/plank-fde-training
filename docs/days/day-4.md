# Day 4: parallel sessions in git worktrees

Dec 7–8 · PRs #38–#46 · Linear WB-5 to WB-11, WB-24

## What we built

- **Four tickets at once**, each in its own git worktree (`../workbot-wb-<n>`)
  with its own branch and `npm install`:

  | Ticket (course) | What                                         | PR  |
  | --------------- | -------------------------------------------- | --- |
  | WB-5 (WB-12)    | `/requests/<id>` detail page, 404 if unknown | #38 |
  | WB-6 (WB-13)    | Buttons that change a request's status       | #41 |
  | WB-7 (WB-14)    | Team and status filters in the address       | #39 |
  | WB-8 (WB-15)    | 8 company policies as Markdown, `/policies`  | #40 |

- **Folder rules** (#42, WB-9): `src/app/api/CLAUDE.md` and
  `content/policies/CLAUDE.md`, loaded only where they apply.
- **Tests that check rules, not examples** (#43): property tests on
  thousands of seeded inputs, form ↔ schema contracts, XSS payloads, API
  abuse, and docs ↔ routes consistency. Over the day, tests went from 43 to 142.
- **Journal** (#44, #45): these notes, and the loop timings moved to Day 2.
- **The public site** (#46, WB-10): `site/` is `workbot-site`, a second
  Next.js app made with `create-next-app`, on port 3001. It is an npm
  workspace with one lockfile; the root tsconfig and ESLint skip it, and the
  root `npm run check` runs the site's check last. `site/AGENTS.md` says what
  it is and is not. Built sequentially, on the loop's clock.

## Numbers

Parallel against sequential (WB-11), merging included:

| Work                         | From                                        | To                         | Total | Per feature |
| ---------------------------- | ------------------------------------------- | -------------------------- | ----- | ----------- |
| 4 tickets in 4 worktrees     | worktrees created, Dec 7 19:25:10 UTC       | last merge (#41), 20:17:03 | 51:53 | **12:58**   |
| The public site, one session | `npm run loop -- start`, Dec 8 14:25:47 UTC | merge (#46), 14:32:20      | 6:36  | **6:36**    |

- **Parallel was slower per feature this time.** Three of the four PRs merged
  within 3 minutes of each other (19:56–19:59 UTC); the fourth set the total.
- **Slowest step, parallel: WB-6.** Its session stopped with its work
  uncommitted; it was moved onto main after the other three merged, its
  conflict in `src/lib/requests.ts` resolved, and merged 18 minutes after
  the rest.
- **Slowest step, sequential: coding (5:27 of 6:36),** which includes
  creating the app and waiting for the owner's approvals. The other steps
  took 1:09 together.
- Pull request open to merge: 1 to 7 minutes each.
- Mutation check: 11 bugs planted on purpose, 11 caught by the new tests.

## What we learned

- **A branch lives in one worktree at a time.** To work on it, enter that
  worktree instead of checking it out again.
- **Worktrees share one git stash.** A bare `git stash pop` can take another
  session's changes; set work aside with a commit or a tagged stash.
- **Scripts must not assume the main folder.** Our ship script ran `cd` into
  the main checkout, which would have committed to `main` from a worktree.
- **Parallel tickets collide where the ticket says they will.** WB-6 had
  built its own detail page while WB-5 built the real one; it was moved onto
  main and kept only its status buttons. `src/lib/requests.ts` conflicted, as
  expected.
- **The merge order drifted.** The plan was WB-12 → 15 in order with a
  rebase each; the PRs merged as #38, #40, #39, #41, and WB-8 used a merge
  commit. The result on main is the same; the history is not.
- **Streaming fixes the status code early.** With Cache Components the shell
  is sent first, so `notFound()` inside `<Suspense>` shows the 404 page with
  HTTP 200 and `noindex`.
- **A notes file can become data.** `content/policies/CLAUDE.md` was read as
  a policy and broke the build; the reader now skips it.
- **Parallel pays only if every session finishes.** Four sessions are as
  fast as the slowest one, and the last to merge also pays for the
  conflicts the others left. Brief each session to commit early, and check
  on the ones that go quiet.
- **Docs drift; links rot.** The README's "Live demo" still pointed to a Day 1
  preview, now behind Vercel login. Codex found it while reviewing the
  site's link to the app (#46).
- **Good tests find bugs.** The new tests found that reads returned the
  stored objects (callers could edit the store) and that `//host` Markdown
  links counted as in-app. Both fixed.

## Open

- Both apps load fonts with `next/font/google`, which downloads them at build
  time. Codex flagged it (P1) for the site; every CI and Vercel build has
  network, so it stays, but a build without network would fail in both.
- The site has no deployment of its own yet; it runs locally on port 3001.
