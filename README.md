<div align="center">

# 🤖 WorkBot

**An enterprise workflow platform, built week by week in Plank's AI FDE Course.**

[![CI](https://github.com/arthurjansen-plank/plank-fde-training/actions/workflows/ci.yml/badge.svg)](https://github.com/arthurjansen-plank/plank-fde-training/actions/workflows/ci.yml)
![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=nextdotjs)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Node](https://img.shields.io/badge/Node-24-5FA04E?logo=nodedotjs&logoColor=white)

**[🚀 Live demo](https://plank-fde-training-3zyg17u29-plank16.vercel.app)** ·
[Health check](https://plank-fde-training-3zyg17u29-plank16.vercel.app/api/health)

</div>

---

## 💡 The idea

Teams lose hours to work that follows the same steps every time: requests that
need an approval, hand-offs between tools, reminders nobody sends. **WorkBot**
turns those steps into workflows that run on their own, with people stepping
in only where a decision is needed.

This repository is the whole project. Day 1 scaffolded it, and every day of
the [AI FDE Course](https://joinplank.com/ai-fde-course) adds to it. There are
no per-day folders: the app itself is the deliverable.

## 🚀 Getting started

You need **Node 24** and **npm**.

```bash
git clone https://github.com/arthurjansen-plank/plank-fde-training.git
cd plank-fde-training
npm ci          # install the exact versions in package-lock.json
npm run dev     # start the app at http://localhost:3000
```

Copy `.env.example` to `.env.local` when the app needs environment variables.
Today it needs none.

### Commands

| Command          | What it does                                                  |
| ---------------- | ------------------------------------------------------------- |
| `npm run dev`    | Start the dev server with live reload                         |
| `npm run build`  | Make a production build                                       |
| `npm start`      | Serve the production build (run `build` first)                |
| `npm run check`  | Lint, format check, type check and build: run before a commit |
| `npm run format` | Fix formatting with Prettier                                  |
| `npm run loop`   | Run and time the pull request loop (see below)                |

Stop the dev server with **Ctrl + C**.

### The pull request loop

Every change goes branch → check → PR → Codex review → CI → merge. The aim is
10 merged PRs an hour, so at most 6 minutes from branch to merge.
`scripts/loop.mjs` runs those steps and times each one:

```bash
npm run loop -- start feature-name   # create the branch, start the clock
# write the code, commit it
npm run loop -- ship                 # check, push, open the PR, Codex review
npm run loop -- merge                # wait for CI and Vercel, merge, back to main
npm run loop -- report               # time per step, and the slowest one
```

Timings go to `.loop/log.jsonl`, which stays on your machine.

## 🗺️ Routes

| Route         | Type | What it is                                                       |
| ------------- | ---- | ---------------------------------------------------------------- |
| `/`           | Page | Landing page: what WorkBot is, with links to settings and health |
| `/api/health` | API  | Health check: returns `{ "status": "ok", "commit": "..." }`      |
| `/settings`   | Page | Settings: this deployment and the Vercel deployments running     |
| `/robots.txt` | File | Tells crawlers to index the pages and skip `/api/`               |

Check that the app is up:

```bash
curl http://localhost:3000/api/health
# {"status":"ok","commit":"local"}
```

`commit` comes from `src/lib/config.ts`: the first 7 characters of the deployed
Git commit on Vercel (`VERCEL_GIT_COMMIT_SHA`), or `local` on your machine. The
same module reads `VERCEL_ENV` (`production`, `preview`, or locally `development`,
or `test` when `NODE_ENV=test`).

`/settings` lists deployments in progress and recent ones from the Vercel API.
Set `VERCEL_TOKEN` and `VERCEL_PROJECT_ID` (plus `VERCEL_TEAM_ID` for a team
project) in `.env.local` to turn it on; without them the page says what to set.

New pages go in `src/app/<route>/page.tsx` and API endpoints in
`src/app/api/<name>/route.ts`. Add each main route to this table.

## 🧱 Tech stack

- **[Next.js 16](https://nextjs.org)** with the App Router and Cache Components
- **React 19** and **TypeScript** in strict mode
- **[Tailwind CSS v4](https://tailwindcss.com)** and **[shadcn/ui](https://ui.shadcn.com)** components
- **ESLint** and **Prettier**, checked in CI by **GitHub Actions**
- Deployed on **[Vercel](https://vercel.com)**

## 📁 Project structure

```text
src/
├── app/                  routes: each folder is a URL
│   ├── layout.tsx        shared layout for every page
│   ├── page.tsx          /
│   ├── settings/         /settings
│   └── api/health/       /api/health
├── components/
│   └── ui/               shadcn/ui components
└── lib/
    ├── config.ts         the app's settings, built from env
    ├── deployments.ts    reads deployments from the Vercel API
    └── env.ts            the only file that reads environment variables
```

From Week 6 the course moves WorkBot into a monorepo, with room for several
apps and shared packages.

## 🤝 Contributing

Read **[AGENTS.md](AGENTS.md)** before changing anything. It holds the
commands and the rules every change follows, for people and AI agents alike.
In short: run `npm run check`, and keep commits small with honest messages.

## 🎓 About the course

When a day is done, open the day's page in the course and press
**Verify Day N**. Plank reads this public repository (it never writes to it)
and checks that the commits since the last verified day are broadly that
day's work. Partial progress counts, and days verify in order. That is why
commit messages matter here: they are what the check reads.

Every verified day appears on the public profile at
`joinplank.com/fde/<github-login>`, with what was shipped and the skills it
added.
