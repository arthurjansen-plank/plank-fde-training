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
the [AI FDE Course](https://joinplank.com/ai-fde-course) adds to it. The app
has no per-day folders: the app itself is the deliverable. What each day
built and taught is in the [course journal](#-course-journal).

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

| Command          | What it does                                              |
| ---------------- | --------------------------------------------------------- |
| `npm run dev`    | Start the dev server with live reload                     |
| `npm run build`  | Make a production build                                   |
| `npm start`      | Serve the production build (run `build` first)            |
| `npm test`       | Run the unit tests once with Vitest                       |
| `npm run check`  | Lint, format, types, tests and build: run before a commit |
| `npm run format` | Fix formatting with Prettier                              |
| `npm run loop`   | Run and time the pull request loop (see below)            |

Stop the dev server with **Ctrl + C**.

### Claude Code skills

Skills in `.claude/skills/` give Claude Code a fixed recipe for common jobs.

| Skill                         | What it does                                                                                                      |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `/component <Name>`           | Creates `src/components/<kebab-name>.tsx` from shadcn/ui primitives, with a test beside it                        |
| `/api-route <name> [methods]` | Creates `src/app/api/<name>/` with Zod schemas, one handler per method and tests                                  |
| `/pre-deploy`                 | Type check, tests, no `console.log` in `src/`, every `.env.example` variable set: a pass/fail table and a verdict |
| `/pr-review [number]`         | Runs the 3 review agents on a PR (or this branch) and writes one review by severity, with a verdict               |

### Claude Code review agents

Subagents in `.claude/agents/` each review code from one angle and leave the
others to the rest. They answer with findings only, most severe first, each
with a file, a line and a one-line fix.

| Agent                  | Looks for                                                       |
| ---------------------- | --------------------------------------------------------------- |
| `bug-hunter`           | Wrong results, crashes, edge cases, missed `await`, stale cache |
| `performance-reviewer` | Needless dynamic routes, client JavaScript, serial requests     |
| `security-reviewer`    | Leaked secrets, unvalidated input, injection, unsafe redirects  |

Ask Claude Code, for example: "use the security-reviewer on this branch".

### Claude Code hooks

`.claude/settings.json` runs Prettier on every file Claude Code edits or
writes in this project, so its changes are always formatted.

### MCP servers

`.mcp.json` connects Claude Code to 3 services over HTTP, so it reads a
ticket, a design or a pull request without you pasting it.

| Server | URL                                  | Sign-in                                          |
| ------ | ------------------------------------ | ------------------------------------------------ |
| Linear | `https://mcp.linear.app/mcp`         | `/mcp` → linear → Authenticate (browser)         |
| Figma  | `https://mcp.figma.com/mcp`          | `/mcp` → figma → Authenticate (browser)          |
| GitHub | `https://api.githubcopilot.com/mcp/` | a token in `GITHUB_PAT`, sent as a Bearer header |

GitHub's token never goes in the file. Start Claude Code with it set:

```bash
GITHUB_PAT="$(gh auth token)" claude
```

On first launch Claude Code asks you to approve the project's servers.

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

### How fast is the loop?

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

### Working with Claude Code

Claude Code works through the loop on its own, with this setup:

- **`AGENTS.md`** gives it the project's commands and rules.
- **`npm run loop`** runs and times each step.
- **Codex** reviews every PR, and checks Claude's work when it finishes.
- **A sound plays** on my machine when Claude asks me something, so I never
  leave it waiting.

It stops for me only where it matters:

- It **asks before every commit**, and shows me the change first.
- It **merges only an approved PR**: a reviewer approves it on GitHub, or I
  say so.
- It **asks** before anything risky or hard to undo, when a choice has real
  trade-offs, or when a check fails without a clean fix.

## 🗺️ Routes

| Route              | Type | What it is                                                                        |
| ------------------ | ---- | --------------------------------------------------------------------------------- |
| `/`                | Page | Landing page: what WorkBot is, with links to settings and health                  |
| `/api/health`      | API  | Health check: returns `{ "status": "ok", "commit": "..." }`                       |
| `/api/requests`    | API  | `GET` lists work requests; `POST` files one (201, or 400 with the issues)         |
| `/admin`           | Page | Admin console: side navigation, and the overview of requests                      |
| `/requests`        | Page | Requests: every work request in a table, newest first                             |
| `/requests/new`    | Page | Intake form: file a request; a Server Action checks it and shows errors           |
| `/requests/<id>`   | Page | One request in full, with buttons that move it to another status; 404 if unknown  |
| `/policies`        | Page | Policies: every company policy, from `content/policies/`                          |
| `/policies/<slug>` | Page | One policy rendered from Markdown, prerendered at build time; unknown slugs 404   |
| `/admin/settings`  | Page | Settings: this deployment and the Vercel deployments (`/settings` redirects here) |
| `/robots.txt`      | File | Tells crawlers to index the pages and skip `/api/`                                |
| `/icon.svg`        | File | The app icon, shown in the browser tab                                            |

Check that the app is up:

```bash
curl http://localhost:3000/api/health
# {"status":"ok","commit":"local"}
```

`commit` comes from `src/lib/config.ts`: the first 7 characters of the deployed
Git commit on Vercel (`VERCEL_GIT_COMMIT_SHA`), or `local` on your machine. The
same module reads `VERCEL_ENV` (`production`, `preview`, or locally `development`,
or `test` when `NODE_ENV=test`).

`/admin/settings` lists deployments in progress and recent ones from the Vercel API.
Set `VERCEL_TOKEN` and `VERCEL_PROJECT_ID` (plus `VERCEL_TEAM_ID` for a team
project) in `.env.local` to turn it on; without them the page says what to set.

New pages go in `src/app/<route>/page.tsx` and API endpoints in
`src/app/api/<name>/route.ts`. Add each main route to this table.

Company policies are Markdown files in `content/policies/`, one per policy, named
`<slug>.md`. Each starts with front matter: `title`, `summary`, `owner` and
`updated` (a date such as `2026-01-31`). `src/lib/policies.ts` reads and checks
them, so a missing field fails `npm test` and the build.

## 🧱 Tech stack

- **[Next.js 16](https://nextjs.org)** with the App Router and Cache Components
- **React 19** and **TypeScript** in strict mode
- **[Zod](https://zod.dev)** to validate API input and output
- **[Vitest](https://vitest.dev)** for unit tests
- **[Tailwind CSS v4](https://tailwindcss.com)** and **[shadcn/ui](https://ui.shadcn.com)** components
- **ESLint** and **Prettier**, checked in CI by **GitHub Actions**
- Deployed on **[Vercel](https://vercel.com)**

## 📁 Project structure

```text
content/
└── policies/             company policies, one Markdown file each
src/
├── app/                  routes: each folder is a URL
│   ├── layout.tsx        shared layout for every page
│   ├── page.tsx          /
│   ├── admin/            /admin, /admin/settings
│   ├── requests/         /requests, /requests/new
│   ├── policies/         /policies, /policies/<slug>
│   └── api/              /api/health, /api/requests
├── components/
│   └── ui/               shadcn/ui components
└── lib/
    ├── config.ts         the app's settings, built from env
    ├── deployments.ts    reads deployments from the Vercel API
    ├── policies.ts       reads and checks the policy files
    └── env.ts            the only file that reads environment variables
```

From Week 6 the course moves WorkBot into a monorepo, with room for several
apps and shared packages.

## 🤝 Contributing

Read **[AGENTS.md](AGENTS.md)** before changing anything. It holds the
commands and the rules every change follows, for people and AI agents alike.
In short: run `npm run check`, and keep commits small with honest messages.

### Commit messages

One change per commit. The subject line follows this pattern:

```text
[TYPE] Short message in the imperative (WB-<n>)
```

| Type        | Use it when the commit…                                      | Example                                                 |
| ----------- | ------------------------------------------------------------ | ------------------------------------------------------- |
| `[CREATE]`  | adds something new: a page, route, component, script         | `[CREATE] Add workflow list page (WB-6)`                |
| `[UPDATE]`  | changes what existing code does, its content or settings     | `[UPDATE] Show branch name on deployments (WB-4)`       |
| `[FIX]`     | fixes a bug: something gave a wrong result or broke          | `[FIX] Show a message when the Vercel token is missing` |
| `[IMPROVE]` | makes it faster, cleaner or easier to use, same behavior     | `[IMPROVE] Cache the Next.js build in CI`               |
| `[REMOVE]`  | deletes code, files or dependencies                          | `[REMOVE] Delete the unused favicon.ico`                |
| `[DOCS]`    | changes only documentation: README, AGENTS.md, `docs/`       | `[DOCS] Add the commit message pattern`                 |
| `[TEST]`    | adds or changes only tests                                   | `[TEST] Check that /api/health runs on each request`    |
| `[CHORE]`   | upkeep with no app change: dependencies, CI, tooling, config | `[CHORE] Move shadcn to devDependencies`                |

- **Ticket id:** when the commit works on a ticket in
  [`docs/backlog.md`](docs/backlog.md), end the subject with its id, like
  `(WB-6)`. That links the commit to the ticket's acceptance criteria. Ticket
  ids go in commit subjects only, never in code.
- **Short:** at most 72 characters, in English, starting with a verb (Add,
  Show, Fix, Remove…), no period at the end.
- **Branch:** `feature-<name>-<detail>`, e.g. `feature-workflows-list-page`.

## 📅 Course journal

What each day built, what we measured and what we learned. Open a day for
the short version; [`docs/days/`](docs/days/) has the full notes.

<details>
<summary><b>Day 1</b> · The starting app and a timed PR loop · PRs #1–#12</summary>

- Built config, `/api/health`, the landing page and `/settings`, then
  `npm run loop` to run and time every step from branch to merge.
- **The loop got 8× faster:** 7:45 per PR by hand, 0:58 with Claude Code and
  the script. The slowest step was waiting for CI and Vercel (0:17).
- **Learned:** the time goes to the steps around the code, so script them;
  run `npm run check` and the Codex review before CI, so nothing runs twice.

[Full notes →](docs/days/day-1.md)

</details>

<details>
<summary><b>Day 2</b> · Tests and Claude Code tooling · PRs #13–#24</summary>

- Added Vitest, the `/component`, `/api-route`, `/pre-deploy` and
  `/pr-review` skills, three review agents and a Prettier hook.
- **Learned:** a test must be able to fail (break it once and watch); write a
  pattern down once as a skill; split reviews by angle (bugs, speed,
  security).

[Full notes →](docs/days/day-2.md)

</details>

<details>
<summary><b>Day 3</b> · Linear, MCP servers and the request flow · PRs #25–#37</summary>

- 24 tickets in Linear with criteria and sizes; Linear, GitHub and Figma
  over MCP; then 7 tickets shipped one PR each: the request model, API, form,
  list and admin console.
- **Numbers:** 7 tickets in about 50 minutes; tests from 20 to 43.
- **Learned:** never reinstall under a running dev server (`rm -rf .next`
  fixes it); an in-memory store is one per server process, so on Vercel
  pages disagree until Postgres on Day 5.

[Full notes →](docs/days/day-3.md)

</details>

<details>
<summary><b>Day 4</b> · Parallel sessions in git worktrees · PRs #38–#43 · in progress</summary>

- Four tickets at once, one worktree each: request detail page, status
  buttons, filters and Markdown policies. Then folder `CLAUDE.md` files and
  tests that check rules, not examples.
- **Numbers:** three PRs merged within 3 minutes of each other; tests from
  43 to 142; 11 planted bugs, 11 caught.
- **Learned:** worktrees share one git stash; scripts must not assume the
  main folder; parallel tickets conflict where the ticket says they will;
  good tests find bugs (two were fixed).

[Full notes →](docs/days/day-4.md)

</details>

## 🎓 About the course

When a day is done, open the day's page in the course and press
**Verify Day N**. Plank reads this public repository (it never writes to it)
and checks that the commits since the last verified day are broadly that
day's work. Partial progress counts, and days verify in order. That is why
commit messages matter here: they are what the check reads.

Every verified day appears on the public profile at
`joinplank.com/fde/<github-login>`, with what was shipped and the skills it
added.
