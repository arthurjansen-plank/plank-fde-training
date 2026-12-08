# Day 4: parallel sessions in git worktrees

Dec 7–8 · PRs #38–#43 · Linear WB-5 to WB-9 · in progress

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

## Numbers

- WB-5, WB-7 and WB-8 merged within 3 minutes of each other (19:56–19:59
  UTC); WB-6 followed 18 minutes later, after moving onto main.
- Pull request open to merge: 1 to 7 minutes each.
- Mutation check: 11 bugs planted on purpose, 11 caught by the new tests.
- The formal parallel-vs-sequential timing is WB-11, still to do.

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
- **Good tests find bugs.** The new tests found that reads returned the
  stored objects (callers could edit the store) and that `//host` Markdown
  links counted as in-app. Both fixed.

## Open

- WB-10: the public site as a second app (`site/`).
- WB-11: time parallel against sequential work, and write both numbers and
  the slowest step in the Day 4 PR descriptions.
- WB-24: one terminal tab with 4 splits, one session per worktree.
