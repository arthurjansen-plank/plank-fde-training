# Day 1: the starting app

Dec 3–4 · PRs #1–#4 · Linear WB-1 to WB-4

## What we built

- **The project**: Next.js 16, React 19, TypeScript, Tailwind v4 and shadcn/ui,
  on Node 24, deployed to Vercel. `AGENTS.md` holds the commands and rules.
- **Configuration** (#1, #2): `src/lib/env.ts` is the only file that reads
  `process.env`; `src/lib/config.ts` turns it into typed settings.
- **`/api/health`** (#1, #2): says the app is up and which commit is deployed.
- **Landing page** (#3) and **`/settings`** (#4): the environment as a badge
  and the latest Vercel deployments.

## Numbers

- 4 PRs, each typed by hand, command by command: 7:45 per PR on average
  (15:47, 5:11, 3:30 and 6:31). Day 2 measured and sped this up.

## What we learned

- **This Next.js is newer than the examples online.** Read the matching page
  in `node_modules/next/dist/docs/` before writing code.
- **One door to the environment.** Reading `process.env` only in `env.ts`
  (ESLint enforces it) keeps secrets in one reviewed place.
- **Small first PRs.** Each feature went in on its own PR, so each one could
  be reviewed and deployed alone.

## Open

- `/api/health` was prerendered at build time, so it reported the build's
  commit. Found in Day 3's review and fixed with `await connection()` (#25).
