# AGENTS.md

Guide for anyone, human or AI, changing this repository.
Keep it short: one fact per line, under one page.

## What this project is

- WorkBot: an enterprise workflow platform, built during Plank's AI FDE course.
- One Next.js 16 app: App Router, React 19, TypeScript, Tailwind CSS v4, shadcn/ui.
- From Week 6 it becomes a monorepo (`apps/`, `packages/`). Keep code easy to move.
- The course grades each day by reading the commits, so the git history matters.
- `.claude/` sets up Claude Code: skills `/component`, `/api-route`, `/pre-deploy`,
  `/pr-review`, `/linear-issue`, `/pr-loop`, `/brief`, `/linear-fleet`, `/likeim5`, `/workflow-map`; reviewers `bug-hunter`, `performance-reviewer`, `security-reviewer`, `brief-reviewer`;
  and a hook that runs Prettier on every file it edits.

## One policy for every agent

This file is the policy for Claude Code, Codex and OpenCode. Each reads it from its own place:

| What         | Claude Code                                    | Codex                                    | OpenCode                                                           |
| ------------ | ---------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------ |
| Instructions | `CLAUDE.md` (`@AGENTS.md`), in each folder too | `AGENTS.md`, nested ones as it works     | `AGENTS.md`, nested ones from `instructions`                       |
| Permissions  | `.claude/settings.json`                        | `.codex/config.toml` (`workbot` profile) | `opencode.jsonc` (`permission`)                                    |
| MCP servers  | `.mcp.json`                                    | `.codex/config.toml` (`mcp_servers`)     | `opencode.jsonc` (`mcp`)                                           |
| Skills       | `.claude/skills/<name>/SKILL.md`               | `.codex/config.toml` (`skills.config`)   | `.claude/skills` itself; `/name` commands in `.opencode/commands/` |

- A new folder `AGENTS.md` gets a one-line `CLAUDE.md` (`@AGENTS.md`) beside it and an entry in
  `opencode.jsonc`'s `instructions`.
- A new MCP server goes in all 3 files. A changed skill needs `npm run sync:commands`.
- `scripts/__tests__/agent-config.test.ts` (in `npm test`) fails when the 3 configs drift, and names the file to fix.
- Codex reads `.codex/config.toml` only in a project `~/.codex/config.toml` marks as trusted, and reads
  at most 32 KB of `AGENTS.md`: keep this file short, and put module notes in `src/AGENTS.md`.
- No agent reads `.env` files or runs `rm -rf`; ask the owner for a value instead.

## Company brain

`brain/` holds what stays true from task to task: the product, the decisions (D1…), the customer and the
house style. It is not the knowledge base (`content/knowledge/`), which holds the customer's own documents.

- Read `brain/README.md` first, then only the note the task needs, by path.
- Cite the note you relied on, in the plan or the PR ("per `brain/style/writing.md`", "per D7").
- When a change makes a note untrue, update the note and its Reviewed date in the same PR. A new decision
  gets the next number in `brain/architecture/decisions.md`.

## Commands

Use npm and Node 24 (set in `package.json` `engines`; CI and Vercel read it).
Do not add a pnpm or yarn lockfile.

- `npm install` installs dependencies.
- `npm run dev` starts the dev server.
- `npm run inngest` starts Inngest's dev server (the workflow engine) against `localhost:3000/api/inngest`;
  its dashboard is `localhost:8288`. Run it beside `npm run dev` for the durable workflows.
- `npm run lint` runs ESLint.
- `npm run format` fixes formatting with Prettier.
- `npm run format:check` checks formatting without changing files.
- `npm run typecheck` generates Next.js types, then runs `tsc`.
- `npm run build` makes a production build.
- `npm test` runs the unit tests once, with Vitest. It skips `*.live.test.ts`: it stays offline.
- `npm run test:live` runs `src/**/*.live.test.ts` on the real API (under $0.01). Run it
  after changing `src/lib/providers.ts` or the model list, and when a key changes; not in CI.
- `npm run check` runs `turbo run` over `turbo.json`'s task graph: `generate:check` (the generated files match
  `content/entities/`), lint, format:check, typecheck, test and build, and the site's lint, typecheck and build, in
  parallel; a task whose inputs didn't change is restored from `.turbo/` (CI caches it). CI runs this too.
- `npm run dev -w site` starts the public site on port 3001.
- `npm run loop -- start|ship|merge|report` runs and times the PR loop.
- `npm run sync:commands` writes OpenCode's `.opencode/commands/<skill>.md` from each skill; run it when a skill changes.
- `npm run health [-- --url <base>]` checks `/api/health` in one line; exit code 1 if not 200.
- `npm run chat [-- --provider --model --effort --temperature --max-tokens --auth]` talks to WorkBot in the terminal.
- `npm run knowledge:index` rebuilds the knowledge base's search index (52 documents → chunks).
- `npm run compare:retrieval [-- --words --only <n>]` answers 10 questions by top-5 retrieval and by the
  research agent (knowledge base only), with grades and tokens; each row ends with both columns' dollars
  (`formatRow` in `src/lib/compare-retrieval.ts`; Haiku, about $0.07).
- `npm run frameworks [-- --only langgraph|claude|openai --topic <id> --thread <id>]` runs the research agent on
  LangGraph.js, the Claude Agent SDK and the OpenAI Agents SDK over the 5 topics in `content/eval/topics.json`: a row
  per run (time, tool calls, tokens, dollars, findings), totals per framework with the change against each one's
  previous run, reports in `.data/frameworks/` (Haiku). Each run appends to `docs/frameworks-history.jsonl`
  (`src/lib/frameworks/history.ts`), with `--note "<text>"`; `--vs <YYYY-MM-DD>` and `--days <n>` only read it.
- `npm run generate [-- --check]` writes the files of each entity described in `content/entities/` (`cli/generate.ts`);
  `--check` fails when a generated file differs from its description or has none. Never edit a generated file.
- `npm run rule "<what the rule should do>" [-- --approve]` asks the model for one rule in the rule language, shows what
  it would change, and with `--approve` adds it to the customer's rules (`cli/rule.ts`).
- `npm run scrape <url> [-- --pages <n> --limit <n> --delay <s> --model <id>]` prints the supplier records on a public
  page as JSON, following its next links (`scrape()` in `src/lib/scrape.ts`; Haiku, about $0.001 a page).
- `npm run github:probe` connects to GitHub's MCP server with `GITHUB_TOKEN`, lists its tools, reads a page of
  `GITHUB_REPO`'s issues and tries a bad token, timing each step (`cli/github-probe.ts`; `docs/integrations.md`).
- What varies by customer goes in configuration (`docs/config.md`, D23): a setting in `content/defaults.json` or the
  customer's `settings`, a rule in a `.rules` file, a kind of record in `content/entities/`; code only reads them.
- A record from another system maps onto `Ticket` or `Contact` in `src/lib/unified.ts` before it is stored, with the
  provider's record whole in `raw`; what has a right answer is a rule in `content/rules.json`, not a prompt (D22).
- A tool that writes to a customer's system takes a `key` and a `dry_run`, goes through `once` in `src/lib/filings.ts`,
  ends its write with a line naming WorkBot and the key, and is listed in `PRIVATE_TOOLS` (D21).
- `npm run browse -- --start <url> "<task>" [--model <id> --max-steps <n> --show]` drives Chrome toward a task from
  screenshots (`browse()` in `src/lib/browse.ts`; Haiku, about $0.002 for the portal fixture). Keep the `--`.
- `npm run video <file> [-- --every <s> --limit <n> --ask "<question>" --model <id>]` reads a recording into a
  timeline, and answers a question with a time (`src/lib/video.ts`; Haiku, about $0.001 for 12 s). Needs ffmpeg
  (`brew install ffmpeg`; CI installs it).
- `npm run extract <file or url> [-- --as invoice|email|letter|job --model <id>]` reads a document into a typed record,
  with a confidence per field and the fields to check (`src/lib/extract.ts`; classifies first without `--as`; Haiku,
  about $0.0005 an email).
- `npm run extract:eval [-- --only <name> --model <id>]` measures the engine on the 30 labeled documents: a Markdown row
  each, then the kinds right and the fields right (`src/lib/extract-eval.ts`; Haiku, about $0.012 and 25 s).
- `npm run eval -- [--task chat|triage|extract|all --smoke --gate --record --report <file>] [--prompt workbot/system@<n>
--runs <n> --only <kind or id> --show]` scores each eval (31 chat, 30 triage, 30 extract; chat by default): a Markdown row per chat case, then each
  task's mean ± 95% margin and its noise (`src/lib/eval.ts`; about $0.02 and 17 s a chat run). `--smoke` keeps the
  pull request subset; `--gate` exits 1 on a hard failure or a mean under 0.70, and warns below the last recorded run
  by more than the noise; `--record` appends to `content/eval/scoreboard.jsonl` (`src/lib/scoreboard.ts`); `--report`
  writes the PR comment. Without `--gate`, exit code 1 on a forbidden phrase. Run it before giving a version traffic.
- `.github/workflows/eval.yml` runs that gate in CI as the check `smoke`, required on `main` with `check`: on every
  pull request, calling the model only when it touches a prompt, tool, model, knowledge or eval (one comment, red on
  FAIL, so the merge is blocked), and the full suite at 04:00 UTC, recorded through one PR from `eval-nightly` that each night adds to while it is open. It needs
  the `ANTHROPIC_API_KEY` Actions secret.
- `npm run eval:calibrate [-- --collect <n>]` checks the judge against a person: `--collect 20` writes 20 replies (the
  kinds in turn) to `content/eval/labels.json` for a person to score, then it has the judge score them and prints
  "Agreement k of n" and the judge's average offset (`src/lib/calibrate.ts`; Sonnet judges, about $0.05).
- `npm run eval:generate -- --task chat|triage|extract --count <n>` writes candidate cases to `content/eval/candidates/`
  (git ignores it) for a person to review: a case per customer document, real requests labeled with their team and
  priority, or invented documents with their records (`src/lib/eval-generate.ts`; Sonnet, triage needs no model).
- `npm run routes [-- --task chat|triage|extract --provider anthropic|openai --runs <n>]` measures each task's eval on
  both sizes of each provider: a Markdown row each (score, spread, $/case, p95 from the traces), "no key" for a provider
  without one (`src/lib/route-eval.ts`; caller `routes`; Haiku and Sonnet, about $1 for `--runs 2`).
- `npm run explain "<question>" [-- --model <id>]` runs the customer-reply pipeline (`explain()` in
  `src/lib/explainer.ts`): the trace as it happens, then the reply. Needs `ANTHROPIC_API_KEY`.
- `ant auth login` (Anthropic's CLI) signs Claude in through the browser; `ANTHROPIC_AUTH=login`
  or `--auth login` uses it instead of `ANTHROPIC_API_KEY`. The token stays in `~/.config/anthropic`.
- `git worktree add ../workbot-<ticket> -b feature-<name> main`, then `npm install`
  in it, gives a ticket its own folder for a parallel session (README, "Parallel
  sessions in worktrees"). Remove it with `git worktree remove` after the merge.
- `npx shadcn@latest add <name>` adds a UI component. Run `npm run format` after.
- `/component <Name>` (a Claude Code skill) creates a component and its test.
- `/api-route <name> [methods]` (a Claude Code skill) creates an API endpoint, its Zod schemas and tests.
- `/pre-deploy` (a Claude Code skill) checks types, tests, `console.log` and env variables.
- `/pr-review [number]` (a Claude Code skill) runs the 4 review agents and merges their findings; its last line is
  exactly `Verdict: approve` or `Verdict: request changes` (`parseVerdict` in `scripts/fleet.mjs` reads it).
- `/linear-issue <task>` (a Claude Code skill) drafts Linear tickets, one per deliverable, split into sub-issues of up to
  2 hours only when it is more than one such PR, all due the day they start; it asks, then creates them.
- `/brief <gap or area>` (a Claude Code skill) writes agent-sized task briefs into `docs/fleet-tasks.md`: one goal,
  checkable criteria, constraints, `changes:`/`reads:` files and the test to write first.
- `/linear-fleet [WB-n ...]` (a Claude Code skill) writes a brief per unblocked sub-issue in `docs/fleet-tasks.md`, does
  the setup a fleet task may not (`package.json`, env), files each brief as a GitHub issue linked on its sub-issue,
  runs the fleet, and closes each sub-issue, then the ticket, as their issues merge. A blocked one waits for the next wave.
- `/likeim5 [area]` (a Claude Code skill) explains WorkBot's design, folders, trade-offs and differences from the course
  to an engineer, in a Claude Doc (all of it, or one area); it changes no files and makes no paid calls.
- `/workflow-map [flow]` (a Claude Code skill) explains one code flow in Portuguese: the order things happen in, what each
  file or message it reads holds (the minimal real example and a field table), who reads it and when, when each path is
  used, and before/after for a change; the same explanation in the terminal and in
  `docs/workflow-map/<folder>/<date>-<flow>.md`, with a Mermaid drawing only when the flow branches (HTML only when asked).
- `docs/fleet-tasks.md` is the open batch; a finished batch moves to `docs/fleet/batch-<n>.md`, and numbers go on.
- `node scripts/fleet.mjs file docs/fleet-tasks.md` files one GitHub issue per task, labeled `fleet`; it refuses a
  task missing a field and 2 tasks that change one file, and skips tasks already filed.
- `node scripts/fleet.mjs dispatch --local 6 --cloud 12 [--only F01,F07]` starts an agent per open fleet issue on the
  branch `fleet/<issue>`: a worktree in `../workbot-fleet/<issue>` with a headless `claude -p` on Sonnet and no MCP
  servers, then `claude --cloud` sessions. A failed start is retried next round (3 at most); state is in `.fleet.json`.
- `node scripts/fleet.mjs status` prints the board: one row per task, queued, running (lane, minutes), PR with CI,
  merged or failed.
- `node scripts/fleet.mjs merge --batch 6` is the fleet's merge queue: it reviews up to 6 open `fleet` PRs with green CI
  (`/pr-review` in headless Claude Code), comments each review, squash-merges the approved ones, then checks `main` in
  `../workbot-fleet/_queue` (`npm run check`, then the PR gate `npm run eval -- --task all --smoke --gate`, signed in with `ant auth login`). A
  failure reverts the last merge through a PR and reopens its issue. A rejected PR gets one retry session; a second
  rejection labels it `needs-person`. Only PRs labeled `fleet` merge without the owner (owner's decision, Day 22).
- `node scripts/fleet.mjs run [--local 6 --cloud 12 --only … --batch 6]` repeats dispatch, merge and status every 2
  minutes until no task is waiting, then `report`: merges per hour, reverts, and brief-to-merge median and p90.
  `report --json` also writes them to `content/eval/fleet.json`.
- A PR labeled `needs-person` is the owner's: merge it, or request changes by pushing to its `fleet/<issue>` branch and
  removing the label, or close it with a better brief: rewrite the issue, then `node scripts/fleet.mjs requeue F07`
  closes the PR, deletes the branch, reopens the issue and queues the task again for dispatch.
- `/pr-loop <WB-n> | merge` (a Claude Code skill) takes a ticket from `main` to an approved PR in 6 stages: lock the
  outcome, build and compress, review rounds, verify, ready with a Progress checklist and a plain-words explanation
  in the terminal; it stops for approval, and `merge` (on the owner's own approval) merges, cleans up and marks it Done.
- Do run `npm run check` and make sure it passes.
- Don't commit, push or merge without the owner's OK. Merge only an approved PR.
  The owner starting a ticket (`/pr-loop <WB-n>`, or asking for it) is the OK to commit and push
  its branch and open its PR, never to merge it.
- Don't loosen ESLint, Prettier or TypeScript settings to make it pass.
- Do keep each commit to one change, with a message that says what it does.
- Do write the subject as `[TYPE] Short message (WB-<n>)`, in English, imperative,
  at most 72 characters. TYPE is one of: CREATE, UPDATE, FIX, IMPROVE, REMOVE,
  DOCS, TEST, CHORE (see `README.md`, "Commit messages").
- Do add the ticket id from `docs/backlog/` when the commit works on a ticket.
  Ticket ids go in commit subjects only, never in code.
- Do name branches `feature-<name>-<detail>`, in lowercase kebab-case.
- Don't commit `.env` files, secrets or build output.
- Do update `README.md` and this file in the same commit when you add a main
  route, command or rule, so both stay true.

## Where files go

- `src/app/<route>/page.tsx` is a page; `src/app/api/<name>/route.ts` is an API endpoint.
- `src/components/ui/` holds shadcn/ui components. Add them with the CLI.
- `src/components/` holds the app's own shared components.
- `src/lib/` holds helpers and other non-UI code.
- Tests live in a `__tests__/` folder beside the code they test: `src/lib/memory.ts` is
  tested by `src/lib/__tests__/memory.test.ts`. Import the code with `@/`, or `../` from there.
  Next.js skips folders that start with `_`, so a test is never a route.
- `src/test/` holds test helpers (a seeded `random`, the app's route map) and
  tests that span the app, such as docs and links matching the real routes.
- `content/knowledge/<section>/<slug>.md` is the knowledge base: 52 documents in 5 sections
  (`policies`, `manuals`, `it`, `faq`, `people`), front matter `title`, `summary`, `owner`,
  `updated`. Only `src/lib/knowledge.ts` reads them (`listDocuments`, `getDocument`);
  `src/lib/policies.ts` is its view of `policies` for the `/policies` pages.
- `content/customers/<id>.json` is a customer WorkBot runs for, and `CUSTOMER` names the one a deployment serves
  (`fieldstone` when unset; `harbor-dental` is the second): the company, the assistant's name, the teams (with what is
  filed to each), filing per document kind, the sections customers may read and its `settings` (routes, the page
  cache's age). Only `src/lib/customer.ts` reads it; `<id>.rules` beside it holds its routing rules.
- `content/eval/documents/` holds the extraction eval's 30 labeled documents (HTML, or `.txt` emails; Chrome makes the
  PDFs and images at run time, so no binaries) and `expected.json`: each one's kind and the fields to score, by path
  (`dates.due`). Score only what a document states plainly; a test checks every path exists in its kind's schema.
- `src/lib/knowledge.ts` also searches them: `chunksOf` (one chunk per `##` section, id
  `<path>#<anchor>`), `indexKnowledge(embedder?)` into the `chunks` table (a `tsvector`, and a
  pgvector `vector(1024)` with an embedder), `find(question, embedder, sections?)` (cosine when the
  index has that embedder's vectors, else any-word `tsquery`; builds the index on an empty table) and
  `grep(pattern, path?, sections?)` over the raw text. Pass `sections` wherever a reader is limited.
- `src/lib/embeddings.ts` is the embedder: Voyage AI's `voyage-3.5` over HTTP, only with
  `VOYAGE_API_KEY` (`embedder()`). Postgres needs the pgvector extension (`brew install pgvector`);
  PGlite loads it from `@electric-sql/pglite-pgvector`.
- `.claude/skills/` holds Claude Code skills, one folder each with a `SKILL.md`.
- `.claude/agents/` holds review subagents, one angle each: bugs, performance, security, and the brief (the issue's criteria).
- `.claude/settings.json` holds project hooks: Prettier formats each file Claude Code edits.
- `.mcp.json` holds the Linear, GitHub and Figma MCP servers, and the local
  database and PostHog ones. Never put a token in it: GitHub reads `${GITHUB_PAT}`
  from the shell; PostHog's personal key stays in `.env.local`.
- `src/mcp/` holds our MCP servers, each a function that takes its dependencies
  (such as the SQL runner) so tests connect to it in memory.
- `mcp/` holds their stdio entry points for `.mcp.json`, run with `tsx`.
  They write only to stderr: stdout carries the MCP messages.
- `cli/` holds terminal programs run with `tsx`, such as `cli/chat.ts`; keep them thin
  loops over code in `src/lib/` (`session.ts`, `chat.ts`), which the tests cover.
- The database MCP server reads only. Keep both guards: the subquery in
  `asSubquery` and the rolled-back `READ ONLY` transaction in `readOnlyQuery`, both in `src/mcp/database.ts`.
- `scripts/` holds dev scripts that run with Node, outside the app.
- `site/` is the public site, a second Next.js app and npm workspace (`workbot-site`).
  Read `site/AGENTS.md` before changing it; the root tsconfig and ESLint skip it.
- `docs/backlog/` copies the Linear tickets (team WB): `week-<n>.md` holds course days `5n-4` to `5n`
  (its day tables, then one `## WB-<n>:` section each, by the ticket's Day); `README.md` is the index.
- `docs/agentic-development.md` is how we work with the 3 agents: the policy, the brain, issue to PR, and how
  to check each agent loads the policy.
- `docs/architecture.md` explains the system in 3 pages: the agents, data, tradeoffs and what is missing. Update it
  when one of those changes (a new agent, table, model or outside service).
- `docs/workflow-map/<day>/` holds flow maps in Portuguese (`/workflow-map`), as Markdown (Mermaid where a flow
  branches), one file per flow and no `README.md` index; GitHub draws them.
- `docs/days/` holds the course journal, one `day-<n>.md` per day: what was
  built, numbers, lessons. Add to it when a day ends; README links each day.
- Some folders have their own `AGENTS.md` with rules for that folder only; read it before working
  there: `src/AGENTS.md` (the app's modules, one line each), `src/app/api/AGENTS.md` (API routes),
  `content/knowledge/AGENTS.md` (the knowledge base) and `site/AGENTS.md` (the public site).
- `.env.example` lists every environment variable, with safe example values.

## Rules for code

- Do read the matching page in `node_modules/next/dist/docs/` first.
  This Next.js is newer than most examples online.
- Do write Server Components by default. Add `"use client"` only when a
  component needs state, effects or browser APIs, and keep it small.
- Do read settings from `config` in `@/lib/config`. Only `config.ts` imports `env`.
- Do get a model with `modelFor(task)` from `@/lib/routing`; never write a model id in application code. A run that
  pins its model (a CLI's `--model`) uses `aiModel(provider, id)`.
- Do read environment variables only through `env` from `@/lib/env`.
  ESLint blocks `process` everywhere else in `src/`.
- Do use `window` and `globalThis` with dot access only (`window.location`).
  ESLint enforces this so nothing can reach `process` through them.
- Do add each new variable to both `src/lib/env.ts` and `.env.example`.
  Put `# optional` on the line above one the app can run without.
- Do import with the `@/` alias instead of long `../../` paths.
- Cache Components is on: routes are prerendered unless they read request data.
  Call `await connection()` first when output must be fresh on every request.
- Keep `/api/health` to one database call, `checkDatabase()` (`select 1`), and no
  other database or network call: 200 when the database answers, 503 when not.
- Do validate API input with Zod and answer 400 with the issues when it fails.
- Do pass SQL values as `$1, $2` params, never inside the text, and parse every row
  with its Zod schema before returning it.
- Don't use `any` or `@ts-ignore`.
- Do style with Tailwind classes. Theme colors live in `src/app/globals.css`.
- Don't edit the blocks below. The Next.js CLI writes them; commit them as they are.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
