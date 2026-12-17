# AGENTS.md

Guide for anyone, human or AI, changing this repository.
Keep it short: one fact per line, under one page.

## What this project is

- WorkBot: an enterprise workflow platform, built during Plank's AI FDE course.
- One Next.js 16 app: App Router, React 19, TypeScript, Tailwind CSS v4, shadcn/ui.
- From Week 6 it becomes a monorepo (`apps/`, `packages/`). Keep code easy to move.
- The course grades each day by reading the commits, so the git history matters.
- `.claude/` sets up Claude Code: skills `/component`, `/api-route`, `/pre-deploy`,
  `/pr-review`, `/linear-issue`, `/pr-loop`; reviewers `bug-hunter`, `performance-reviewer`, `security-reviewer`;
  and a hook that runs Prettier on every file it edits.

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
- `npm run check` runs lint, format:check, typecheck, test and build, then the site's
  check (`npm run check -w site`). CI runs this too.
- `npm run dev -w site` starts the public site on port 3001.
- `npm run loop -- start|ship|merge|report` runs and times the PR loop.
- `npm run health [-- --url <base>]` checks `/api/health` in one line; exit code 1 if not 200.
- `npm run chat [-- --provider --model --effort --temperature --max-tokens --auth]` talks to WorkBot in the terminal.
- `npm run knowledge:index` rebuilds the knowledge base's search index (52 documents → chunks).
- `npm run compare:retrieval [-- --words --only <n>]` answers 10 questions by top-5 retrieval and by the
  research analyst (knowledge specialist only), with grades and tokens; each row ends with both columns' dollars
  (`formatRow` in `src/lib/compare-retrieval.ts`; Haiku, about $0.07).
- `npm run scrape <url> [-- --pages <n> --limit <n> --delay <s> --model <id>]` prints the supplier records on a public
  page as JSON, following its next links (`scrape()` in `src/lib/scrape.ts`; Haiku, about $0.001 a page).
- `npm run browse -- --start <url> "<task>" [--model <id> --max-steps <n> --show]` drives Chrome toward a task from
  screenshots (`browse()` in `src/lib/browse.ts`; Haiku, about $0.002 for the portal fixture). Keep the `--`.
- `npm run video <file> [-- --every <s> --limit <n> --ask "<question>" --model <id>]` reads a recording into a
  timeline, and answers a question with a time (`src/lib/video.ts`; Haiku, about $0.001 for 12 s). Needs ffmpeg
  (`brew install ffmpeg`; CI installs it).
- `npm run extract <file or url> [-- --as invoice|email|letter|job --model <id>]` reads a document into a typed record,
  with a confidence per field and the fields to check (`src/lib/extract.ts`; classifies first without `--as`; Haiku,
  about $0.0005 an email).
- `npm run extract:eval [-- --only <name> --model <id>]` measures the engine on the 18 labeled documents: a Markdown row
  each, then the kinds right and the fields right (`src/lib/extract-eval.ts`; Haiku, about $0.012 and 25 s).
- `npm run eval -- --prompt workbot/system@<n> [--runs <n> --only <kind or id> --show]` scores a version of the system
  prompt on the 12 golden cases: a Markdown row each, then the mean ± spread (`src/lib/eval.ts`; Haiku, about $0.02
  and 17 s a run; exit code 1 on a forbidden phrase). Run it before giving a version traffic.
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
- `/pr-review [number]` (a Claude Code skill) runs the 3 review agents and merges their findings.
- `/linear-issue <task>` (a Claude Code skill) drafts Linear issues, asks, then creates them.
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
- Do add the ticket id from `docs/backlog.md` when the commit works on a ticket.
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
- `content/eval/documents/` holds the extraction eval's 18 labeled documents (HTML, or `.txt` emails; Chrome makes the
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
- `.claude/agents/` holds review subagents, one angle each: bugs, performance, security.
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
  `src/mcp/database.ts` and the rolled-back `READ ONLY` transaction in `mcp/database.ts`.
- `scripts/` holds dev scripts that run with Node, outside the app.
- `site/` is the public site, a second Next.js app and npm workspace (`workbot-site`).
  Read `site/AGENTS.md` before changing it; the root tsconfig and ESLint skip it.
- `docs/backlog.md` copies the Linear tickets (team WB), one `## WB-<n>:` section each.
- `docs/architecture.md` explains the system in 3 pages: the agents, data, tradeoffs and what is missing. Update it
  when one of those changes (a new agent, table, model or outside service).
- `docs/days/` holds the course journal, one `day-<n>.md` per day: what was
  built, numbers, lessons. Add to it when a day ends; README links each day.
- Some folders have their own `CLAUDE.md` with rules for that folder only; read it
  before working there: `src/app/api/CLAUDE.md` (API routes) and
  `content/knowledge/CLAUDE.md` (the knowledge base: sections, front matter, headings).
- `src/lib/env.ts` is the only file that reads `process.env`.
- `src/lib/db.ts` is the only file that talks to the database; call `query(text, params)`.
  Tables live in `src/lib/schema.ts`, as statements safe to run again (IF NOT EXISTS).
- `src/proxy.ts` runs before each page (Next.js 16's name for middleware); it sets the
  anonymous `visitor` cookie. Keep it self-contained: it imports nothing from `src/`.
- `src/lib/visitor.ts` is the only place that reads that cookie: `visitorId(request?)` gives the visitor's
  id, or `undefined` (no cookie, or not a UUID). Memories and analytics key on it.
- `src/lib/analytics.tsx` is the only place that talks to PostHog: `track(event, props)` in
  actions and pages, `<Track event="..." />` for page views. Add new events to its
  `AnalyticsEvents` type, in snake_case, with ids and categories only, never typed text.
- `src/lib/request-model.ts` holds request schemas and labels (safe to import anywhere);
  `src/lib/requests.ts` holds the queries.
- `src/lib/config.ts` holds the app's typed settings, built from `env`.
- `src/lib/providers.ts` calls the model providers for the terminal: `anthropic()` and
  `openai()` return the same `Provider`; each model lists its price per million tokens, and
  `costOf(modelId, usage)` prices tokens with it, cached ones at their own rate (undefined for an unlisted model).
  Its `stream` runs the tool loop; `runTool` turns every tool failure into an error result.
- `src/lib/web-chat.ts` is the web chat on Vercel's AI SDK (`/api/chat`): `chatModel()`,
  `chatTools` (the same registry) and `streamChat`. Use the model lists in `providers.ts`;
  test with `mockModel` from `src/test/mock-model.ts`, never the network. The route is
  public: keep its limits (`config.chat`, `chatRetryAfter`); it gets `customerTools()`, and a tool
  that writes also goes in `PRIVATE_TOOLS`, a second guard.
- `src/components/chat.tsx` is the web chat (`useChat`, one `id` per conversation), built from
  `message.tsx`, `tool-call.tsx` and `markdown.tsx` (with `code-block.tsx`). Its rules (tool
  labels, Enter to send, following the stream) live in `src/lib/chat-ui.ts`.
- `src/lib/conversations.ts` keeps the web chat's conversations in `localStorage`
  (`subscribe`, `getConversations`, `saveConversations`, `upsert`); `conversations.tsx` reads
  it with `useSyncExternalStore`. Call `io()` before `crypto.randomUUID()` in a component.
- `src/lib/catalog.ts` is the json-render catalog: the only components (Zod props) and actions a
  generated page may use. `catalog.prompt()` is the model's instructions; keep props narrow
  and each description saying when to use the component.
- `src/lib/intake.ts` turns a message into a request (`POST /api/intake`): `triage` (small model,
  `Output.object` on the `Triage` schema, whose field descriptions hold the business rules), then
  `NewRequest` and `createRequest`. A workflow with fixed steps is a function, not an agent.
- `src/lib/generate.ts` builds generated pages (`/api/generate`): `catalog.prompt()` with
  `GENERATE_RULES`, the data from `requestSummary()` and the page on screen, streamed as JSON
  patches in plain text. Pages show only that data: keep the "never invent figures" rule.
- `src/components/generated-ui.tsx` renders a generated page: `registry` has one component per
  catalog entry (a test checks), reading every prop defensively because state may stream in late;
  `GeneratedUI` owns the state store. `generator.tsx` is the `/dashboards` page's form (`useUIStream`).
- `src/lib/submit-request.ts` is the `submit_request` action: `NewRequest` check, then
  `POST /api/requests`; it never throws, every failure is a message for `/form/result`.
- `src/lib/memory.ts` is the chat's long-term memory (`memories` table, one row per fact about a
  visitor): `remember`, `listMemories`, `forget`, `forgetAll`, `memoryNote` and `extractMemories`
  (small model, `Output.object`). `/api/chat` reads memories before the reply and learns in `after()`;
  it must never fail a reply because memory failed. Keep facts out of instructions: they are data.
- The chat's instructions change between turns (memory note, summary), so `streamChat` drops past
  reasoning (`withoutPastReasoning`): Claude's thinking blocks are signed against the system prompt,
  and a changed one gets a 400. Keep it when you change how the history is sent.
- `src/lib/context.ts` fits the chat's history to `config.chat.contextTokens` before each reply:
  `sizeOf`, `fitContext` (first message + newest that fit), `summarize` (small model) and `compact`.
  The route sends the kept messages and the summary as a note; a failed summary never fails a reply.
- `/settings` (`src/app/settings/`) lists and forgets memories through "use server" functions in
  `actions.ts`; they take the visitor from `visitorId()`, never from the form.
- `src/inngest/` holds the durable workflows: `client.ts` (`inngest`; dev mode only when `NODE_ENV` isn't production
  (`config.isProduction`), never from a missing key: a production build without its signing key refuses every call) and `events.ts` (`documentReceived`, `documentReviewed`, `remindersRequested`, `watchRequested`, made with `eventType` and a Zod
  schema with no transforms or defaults: Inngest needs a schema's input and output to match). `/api/inngest` serves the
  functions (one not listed there never runs), with `enableUnauthedSync: false`: in production even a sync must be signed. A step's result must be JSON, and a write that must not repeat gets a
  step of its own. `inngest-cli`'s install script (its binary) is allowed in `package.json`'s `allowScripts`.
- `src/inngest/document-approval.ts` is the approval workflow (`retries: 3`; `onFailure` marks the row failed): steps
  `classify`, `extract`, `ask-for-review` and `review` (`waitForEvent` on `documentReviewed`, `match: "data.id"`,
  `timeout: "3d"`) when a field is doubtful, then `file`, `attach`, `notify`; `reject` and `expire` end it. Each step
  writes its outcome to the inbox row. Every write is safe to repeat (a step whose result wasn't recorded runs again):
  the request and its record take the row's id (`createRequest(input, id)`, `saveDocument(…, id)` return the existing
  row), and each message has a key (`notify(…, key)`). The wait runs beside `ask-for-review` (`Promise.all`), so a fast
  answer isn't missed; a correction may only set the fields in `review`. `classify` first checks the row is still `received`: an event delivered twice ends `skipped`. `markFailed` never fails a filed row. Test it
  with `@inngest/test`, a new `InngestTestEngine` per run (it keeps its step mocks), `review` mocked on `step.waitForEvent`.
- `src/lib/inbox.ts` is the `inbox` table (the file as `bytea`, `status`, `kind`, `record`, `confidence`, `review`,
  `request_id`, `error`): `receive` (the type from the bytes, `sniff`; 10 MB at most), `fileOf`, `getItem`, `updateItem` (a step's outcome; a key left out stays),
  `listInbox`, `waitingSince(hours)`, `discard(ids)`, `isMoving(item)`. `src/lib/notify.ts` is the outbox (`notifications`): `notify(recipient, message,
link)`, a link inside WorkBot, and `listNotifications`.
- `src/inngest/reminders.ts` runs at 9:00 UTC and on `remindersRequested`: `find-waiting` (`waitingSince(24)`, 100 at most) then
  `remind-<id>` each, `find-stale` (`openSince(7)` in `requests.ts`, 100 at most) then `check-in-<id>` each. The run's id is in each
  message's key, so a repeated step sends once and the next run reminds again.
- `src/inngest/watch.ts` runs every hour and on `watchRequested`: `measure` (`traceSummary(1)` and `(24)`), then an alert
  to `ops` when over 10% of at least 10 calls failed, and one a day when the spend passes `config.alerts.dailyDollars`.
- `src/lib/rate-limit.ts`: `allow(key, { limit, per })` is a token bucket (the AI routes, through `chatRetryAfter`: 20 per
  5 minutes a visitor, 3 times that an IP); `rateLimiter` is a strict count for hourly caps. Both in memory.
- `src/app/admin/inbox/` is the document inbox. Its actions only send events (`uploadDocuments`, all or nothing;
  `review`; `runReminders`) and return a message when they can't; keep their hourly caps, the page has no login. Never
  show a row's `uploader` or a message's raw recipient: a visitor's id is their identity (`recipientName`). `live.tsx`
  has the client parts: `AutoRefresh` (only while a row `isMoving`) and `EventButton`.
- `src/lib/tracing.ts` records every model call in `traces` (tenant, name, prompt version, tokens, dollars, ms, the
  error's name; never text or an error's message): `chatModel()` returns `traced(model)`, and each route, action and
  workflow step that picks a model wraps the call in `withTrace({ tenant, name, prompt? }, fn)` (a test checks). Outside
  it nothing is recorded, so scripts need no database. `Session.record` does the terminal's. `recordTrace` never throws.
  `/admin/traces` shows `traceSummary(24)`, which shortens a visitor's id (`tenantName`): it is their identity.
- `src/lib/prompts.ts` keeps each prompt's versions (`prompts` table): `versions(name)` (seeds version 1 from the code),
  `addVersion` (0% of the traffic), `setShares` (must add up to 100, else a `SplitError`), `promptAt(label)` and `promptOf(name, tenant)`,
  which picks by `bucketOf` (FNV-1a of who they are, modulo 100) and never throws (the code's prompt, `@code`, after
  1.5 s). Don't change `bucketOf`: everyone would switch version. Changing `system-prompt.ts` doesn't change a database
  that has version 1: add a version on `/admin/prompts`.
- `src/lib/eval.ts` scores the chat's prompt: `loadGolden` (`content/eval/golden.json`: 5 `answer`, 3 `escalate`, 4
  `refuse`), `answer(question, { system, model })` (the chat's tools by word search, 6 steps), `judge(golden, reply,
model)` (a `mustNotContain` phrase or an empty reply is 0 without the model) and `stats`. The judge knows only the
  criteria, so put the facts in them; a phrase must be one a good refusal never repeats. Calls go to the tenant `eval`.
- `src/lib/admin.ts`: `refuseAdmin(password)` guards what changes every visitor's WorkBot. A production build asks for
  `ADMIN_PASSWORD` and refuses without one; call it first in each such action, and never send the password back.
- `src/lib/request-body.ts` reads a JSON body with a size cap (`readJsonBody`) for the public AI routes.
- `src/lib/research.ts` runs `/research`: plan (small model), gather, extract and write (large
  model). Check a model's JSON with Zod between steps; every call goes to `spend`.
- `src/lib/agent.ts` is the agent loop, written without a framework: `runAgent` declares the tools
  without `execute`, runs each call itself (a failure goes back as an error result), and ends on a
  text answer, the `done` tool or a limit: steps, dollars (`priceOf` in `providers.ts`; an unpriced
  model is refused) or seconds (one deadline aborts model calls and races tools). Test agents with
  `mockAgentModel` from `src/test/mock-model.ts`.
- `src/lib/explainer.ts` is the customer-reply pipeline on the Claude Agent SDK
  (`@anthropic-ai/claude-agent-sdk`): an orchestrator prompt and 3 subagents (`researcher` on Haiku
  with the knowledge tools over the in-process MCP server `knowledge`; `writer` and `editor` on
  Sonnet, no tools). Hooks on the `Agent` tool: `foreground`, `guardrail` (unsourced facts, a
  `REVISE` without numbered edits) and `recorder` (the trace). Test hooks by calling them directly.
- `src/lib/knowledge-tools.ts` is the knowledge base as a filesystem: `knowledgeTools({ sections })`
  returns `find` (top 10 paths and scores), `ls`, `cat` (`path#heading` or a whole document) and `grep`.
  A path outside the sections is "not found", the same as a missing one. `customerSections` is
  `faq` and `policies`: all the public web chat and the reply pipeline's researcher may read.
- `src/lib/investigate.ts` is the research analyst on `runAgent`: `investigate(question, { analyst, specialist },
options)`. The analyst delegates to 2 specialists, each a tool whose run is its own `runAgent` on the small
  model (`specialist()`): `ask_knowledge_base` (`find`, `ls`, `cat`, `grep`, every section) first, `ask_web`
  (`read_url`, `browse_site`, `web_search` with `BRAVE_SEARCH_KEY`) only for gaps. All 3 share one findings list
  (`save_finding`; each specialist starts from "Known so far"), and each logs typed `Entry` records (agent,
  time) and its own cost. Limits: 8 steps, $0.20, 90 s a specialist; 15, $0.50, 300 s the analyst, whose
  deadline also stops a running specialist (`runAgent`'s `signal`). A run cut short returns `partialReport`.
  `/investigate` in `npm run chat` runs it (`runInvestigation` in `chat.ts`): one line per entry (`formatEntry`:
  clock, agent, `·` thought, `⚙` tool, `✓` finish), then the cost by agent and in all; it records each agent's tokens.
- `src/lib/reports.ts` files the analyst's reports on requests (`reports` table, cascade on delete): `saveReport` and
  `latestReport`. `investigateRequest(id)` in `src/app/requests/[id]/actions.ts` runs `investigate` on the request,
  saves, tracks `request_investigated` and calls `refresh()`; keep its per-request limit (3 an hour). It never
  throws: when no report is made it returns a message, which `InvestigateForm` (`useActionState`) shows. The page sets
  `maxDuration = 300`; `ResearchSection` shows the latest report, `PendingButton` the pending state.
- `src/lib/recordings.ts` keeps what a recording became (`recordings` table, cascade on delete: `name`, `seconds`,
  `scenes`, `summary`; never the video): `saveRecording`, `listRecordings`, `getRecording`. `attachRecording(id, state,
formData)` in the request actions reads the video in a temporary folder (removed in a `finally`), saves, tracks
  `recording_attached`, calls `refresh()`; `askAboutRecording(recordingId, state, formData)` returns `{ question,
answer }`. Keep their caps (3 recordings, 20 questions an hour a request) and `next.config.ts`'s 50 MB limits
  (`serverActions.bodySizeLimit` and `proxyClientMaxBodySize`). `RecordingsSection` shows them on the request page.
- `src/components/pending-button.tsx` is a form's button for a slow Server Action (`useFormStatus`: disabled, spinner,
  `busy` label); Investigate, Ask and `FileUpload` use it. `type="button"` keeps it from submitting.
- `src/components/file-upload.tsx` is a one-choice upload (`FileUpload`: the button opens the picker, choosing a file
  submits; the action's message shows under it). Attach a recording and File it from a document use it.
- `src/lib/voice-model.ts` is the voice call's rules: `Voice` (`state`, `turns`, `interim`) and the pure reducer
  `next(voice, event)` over 4 states and 5 events. The interruption is one branch: `heard` while `speaking` is heard
  as if `listening`. Keep it free of browser objects; the page runs the side effects when the state changes.
- `src/lib/voice.ts` is the voice line's next line: `voiceTurn(turns, model)` (small model, `Output.object` on
  `VoiceReply`) gives `say` (at most 300 characters) and `done`; when done, or after 2 questions, the caller's words
  go through `intake` and the last line names the team and the title. `POST /api/voice` is public: keep its body cap
  and `chatRetryAfter`.
- `src/components/voice-line.tsx` is `/voice`: the reducer in `useReducer`, effects for thinking (post to
  `/api/voice`) and speaking (whose cleanup cancels the speech). Speech is behind `Listener` and `Speaker`
  (`webSpeechListener`, `webSpeechSpeaker`); `src/web-speech.d.ts` types `SpeechRecognition`. A typed box feeds the
  same reducer when there is no speech.
- `src/lib/video.ts` reads a recording: `extractFrames(file, { every, limit })` (ffmpeg `fps`, at most 1024 px
  wide, PNGs on `image2pipe`, cut by `splitPngs` along each PNG's chunks), `duration` (ffprobe), `describeFrames`
  (8 frames a call, each image after a text part with its time, `Output.object`), `summarize` (m:ss spans) and
  `askRecording` (answers from the frame notes, with the time). `src/test/labeled-video.ts` makes a test recording.
- `src/lib/document-model.ts` holds the 4 document schemas the model fills in, keyed by kind in `schemas` (`invoice`,
  `email`, `letter`, `job`), with `KINDS` and `KIND_LABELS`. Every field has a `describe()` (last, after `nullable()`, so
  the JSON Schema carries it; a test checks), `nullable()` where a document may not say it, and enums whose description
  explains each value. Dates are YYYY-MM-DD and amounts plain numbers, checked by Zod. Safe to import anywhere.
- `src/lib/extract.ts` is the extraction engine: `Source` (text, url, or a PDF/PNG/JPEG/WebP file), `prepare` (a page
  fetched once through `fetchPage` and `htmlToText`, so classify and extract read the same text), `content` (a
  file whole, as a file part: no OCR), `fromPath`, `classify` (one-field schema
  over `KIND_LABELS`) and `extract(source, schema, model, { attempts, threshold })`. It wraps the schema as `{ data,
confidence: [{ field, score }] }`; on `NoObjectGeneratedError` it appends the raw text as an assistant message and
  "That did not match the schema: <reason>" (`reasonOf`: each Zod issue with its path), up to 3 calls, then throws
  `ExtractionError`. `review` is the fields under 0.7, or with no score.
- `src/lib/extract-eval.ts` scores the extraction eval: `same(expected, actual)` (a string by containment, ignoring
  case, spacing and punctuation; a number to the cent; a list or a record when every expected item or key matches),
  `at`, `score`, `formatRow`, `formatTotals`. `cli/extract-eval.ts` renders, classifies, extracts with the expected
  kind's schema (so the 2 numbers stay apart) and prints.
- `src/lib/documents.ts` files documents as requests: `toRequest` (invoice → finance; an email's complaint or question →
  support; the rest → operations; an email's urgency is the priority), `fileSource` (a PDF or image by its bytes, `sniff`; 10 MB at most),
  `ingest(source, name, model)` (prepare, classify, extract, `createRequest`, `saveDocument`; if the document can't be
  saved the request is deleted, so none is left without its record; `INGEST_SECONDS` (110) bounds it), `saveDocument` and `listDocuments` (`documents`
  table, cascade on delete; the file isn't kept). `POST /api/documents` (`{text}`, `{url}` or form-data `document`;
  `maxDuration = 120`, `chatRetryAfter`) and `submitDocument` in `src/app/requests/new/actions.ts` (redirects to the
  request) call it; `DocumentsSection` and `DocumentFields` show the record, with Check on each field in `review`.
- `src/lib/browse-site.ts` is the web specialist's `browse_site({ url, task })`: `browse` (8 steps) on a new browser,
  closed in a `finally`. Only a thrown error is retried, once; `gave_up`, `stopped` or 2 throws fall back to the page's
  text (`readPage`), named in the result. It never throws. Each model call's cost goes to `spend` as it happens.
- `src/lib/tool.ts` says what a tool is (`Tool`, `tool()`, `inputJsonSchema`): `run` parses its
  input, so a schema's defaults apply to every caller. A tool's `input` is always a `z.object`.
- `src/lib/tools.ts` holds the tools and the two sets: `employeeTools()` (terminal, agents: knowledge
  tools over every section, calculator, `read_url`, `save_note`, `web_search` with a Brave key) and
  `customerTools()` (web chat: knowledge tools over `customerSections`, calculator, `read_url`). Each
  tool's logic lives in its own module with its own test. A description says when to call the tool.
- `src/lib/web.ts` is the only place that fetches a URL a model or a user chose (`fetchPage`, and
  `readPage` on it). Keep its guards: public http(s) addresses only, every redirect hop checked,
  512 KB read at most.
- `src/lib/scrape.ts` is the scraper: `scrape(url, Item, model, { pages, limit })` sends each page's
  text to the model with a Zod schema (`Output.object`) and follows `nextLink` (`rel="next"`, or a
  link reading next, more, older, › or »). `Supplier` keeps each value in the page's words, or null.
- `src/lib/browser-agent.ts` is the browser an agent drives: the 9-method `Browser` interface and
  `chromeBrowser(start)`, Playwright (`playwright-core`) on the installed Chrome, headless at 1024×768.
  Keep `bounds(start)` on every request (the start site and public addresses only), and keep sending each
  http(s) request from the route through `web.ts` (`guardedFetch`; the start site on its pinned addresses):
  Chrome would resolve a name again (DNS rebinding), and `route()` doesn't see the redirects it follows.
  `route()` doesn't see WebSockets either: `routeWebSocket` closes every one.
- `src/lib/browse.ts` is the screenshot loop: `browse(goal, start, model, browser, { maxSteps, on })` sends the
  task, address, actions so far and a PNG, gets one `Action` (a discriminated union, each with a `why`) through
  `Output.object`, and runs it. It ends on `done`, `give_up` or "Stopped after N steps"; a failed action goes
  back to the model as an error. Test it with a fake `Browser`; `src/lib/fixtures/legacy-portal.html` is the
  live test's portal.
- `.env.example` lists every environment variable, with safe example values.

## Rules for code

- Do read the matching page in `node_modules/next/dist/docs/` first.
  This Next.js is newer than most examples online.
- Do write Server Components by default. Add `"use client"` only when a
  component needs state, effects or browser APIs, and keep it small.
- Do read settings from `config` in `@/lib/config`. Only `config.ts` imports `env`.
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
