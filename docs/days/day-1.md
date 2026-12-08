# Day 1: the starting app and a timed PR loop

Dec 3–4 · PRs #1–#12 · Linear WB-1 to WB-4

## What we built

- **The project**: Next.js 16, React 19, TypeScript, Tailwind v4 and shadcn/ui,
  on Node 24, deployed to Vercel. `AGENTS.md` holds the commands and rules.
- **Configuration** (#1, #2): `src/lib/env.ts` is the only file that reads
  `process.env`; `src/lib/config.ts` turns it into typed settings.
- **`/api/health`** (#1, #2): says the app is up and which commit is deployed.
- **Landing page** (#3) and **`/settings`** (#4): the environment as a badge
  and the latest Vercel deployments.
- **`npm run loop`** (#5): one script runs branch → check → push → PR →
  Codex review → CI → merge, and times each step.
- **Polish, through the loop** (#6–#11): 404 page, favicon, `robots.txt`,
  page metadata, footer, and a cached Next.js build in CI.

## Numbers

The course target is 6 minutes from branch to merge (10 PRs an hour).

| How                          | PRs    | Average per PR |
| ---------------------------- | ------ | -------------- |
| By hand, every command       | #1–#4  | 7:45           |
| Claude Code + `npm run loop` | #6–#10 | 0:58           |

About **8× faster**. Time per step for #6–#10:

| check | push | pr   | review | ci   | merge | coding |
| ----- | ---- | ---- | ------ | ---- | ----- | ------ |
| 0:05  | 0:02 | 0:04 | 0:09   | 0:17 | 0:07  | 0:14   |

The slowest step is `ci`: waiting for GitHub Actions and the Vercel deploy.

## What we learned

- **The gain is around the code, not in it.** The changes were small; the
  time went to typing commands and remembering the next one. One script
  removed that.
- **Catch problems before the push.** `npm run check` runs locally and Codex
  reviews before the merge, so CI rarely fails and nothing runs twice.
- **This Next.js is newer than the examples online.** Read the matching page
  in `node_modules/next/dist/docs/` before writing code.
- **One door to the environment.** Reading `process.env` only in `env.ts`
  (ESLint enforces it) keeps secrets in one reviewed place.
- **Approval rules belong in writing.** Claude asks before every commit and
  merges only an approved PR; `AGENTS.md` says so (#12).

## Open

- `/api/health` was prerendered at build time, so it reported the build's
  commit. Found in Day 3's review and fixed with `await connection()` (#25).
