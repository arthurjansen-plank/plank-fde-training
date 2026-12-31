# AGENTS.md (src/)

The app's modules, one line each: what each holds and the rule that keeps it right. The root `AGENTS.md`
covers the project, the commands and the rules for code; `src/app/api/AGENTS.md` covers API routes.

## Modules

- `src/lib/env.ts` is the only file that reads `process.env`.
- `src/lib/db.ts` is the only file that talks to the database; call `query(text, params)`.
  Tables live in `src/lib/schema.ts`, as statements safe to run again (IF NOT EXISTS).
  A changed `SCHEMA` runs again on the open connection before the next query, so a running dev
  server picks up a merged migration without a restart.
- `src/proxy.ts` runs before each page (Next.js 16's name for middleware); it sets the
  anonymous `visitor` cookie and sends visitors without a session to sign in (`/admin`, `/requests`, `/dashboards`,
  `/voice`); it only sees that a cookie or bearer is there, so `requireUser` (`src/lib/auth.ts`) checks it where data is
  read. Keep it self-contained: it imports nothing from `src/`.
- `src/lib/visitor.ts` is the only place that reads that cookie: `visitorId(request?)` gives the visitor's
  id, or `undefined` (no cookie, or not a UUID). Memories and analytics key on it.
- `src/lib/analytics.tsx` is the only place that talks to PostHog: `track(event, props)` in
  actions and pages, `<Track event="..." />` for page views. Add new events to its
  `AnalyticsEvents` type, in snake_case, with ids and categories only, never typed text.
- `src/lib/customer.ts` is the customer as configuration: it parses `content/customers/<CUSTOMER>.json` when it
  loads (`loadCustomer`; `fieldstone` when `CUSTOMER` is unset) (`Customer`:
  unique team ids of a to z, and every filing rule and the default team on a team with `files`, the teams that take
  requests) and exports `customer`, `requestTeams()`, `teamList()`, `TEAMS` and `TEAM_LABELS` ("operations, finance or support"). The prompts,
  triage's team field, `TEAMS`, filing and `customerSections` are built from it; `systemPromptFor(customer)` builds the
  chat's prompt for any customer. What varies by customer goes
  in the file, never in code, the assistant's name (`customer.assistant`) included; the tools, schemas and workflows stay
  code. Server code only: pages pass what a client component needs as props.
- `src/lib/knowledge-model.ts` holds the knowledge base's `SECTIONS` (safe to import anywhere; `knowledge.ts` reads
  the files).
- `src/lib/request-model.ts` holds request schemas and labels with no customer (safe to import anywhere): `RequestDraft`
  and `WorkRequest` take any team, and `requestModel(teams)` builds the ones that check it. `src/lib/requests.ts` builds
  them from the customer's `TEAMS` (`NewRequest`, `parseRequestFilters`, …) and holds the queries. A client component
  gets the assistant's name and the team names as props, never from `customer.ts`.
- `src/lib/config.ts` holds the app's typed settings, built from `env`; `config.settings` is the resolved settings.
- `src/lib/settings.ts` is pure (no `config`, no customer): `TASKS`, `ROUTE_NAMES`, `parseRoutes`, `Settings`,
  `Overrides` and `resolve(defaults, overrides, routes)`, the one order of precedence (`docs/config.md`, D23).
- `src/lib/rule-language.ts` is the rule language: the Ohm grammar, `parseRules(text)` (a `RuleSyntaxError` with line
  and column) and `printRules(rules)`; a table printed and parsed is the same table. A new kind of rule changes the
  grammar, the semantics, the printer and the BNF in `docs/config.md` together.
- `src/lib/entity-model.ts` (`Entity`) and `src/lib/entity-generator.ts` (`generate`, `index`, `sync`) turn
  `content/entities/*.json` into code; never edit a file that starts with "Generated from", change its description.
- `src/lib/providers.ts` calls the model providers for the terminal: `anthropic()` and
  `openai()` return the same `Provider`; each model lists its price per million tokens, and
  `costOf(modelId, usage)` prices tokens with it, cached ones at their own rate (undefined for an unlisted model).
  Its `stream` runs the tool loop; `runTool` turns every tool failure into an error result.
- `src/lib/routing.ts` chooses every model: a call site names its task (`modelFor("chat")`; 8 tasks in `TASKS`), and
  `routes` maps each task to its routes in order, a provider and a size (`anthropic/small`) resolved against
  `MODEL_SIZES` in `providers.ts`. `ROUTES` (`task=provider/size`) puts a route first; a bad pair throws when the module
  loads, naming the tasks and routes. `modelFor` chains a task's routes (`chain` in `fallback.ts`: a transient error,
  `isTransient`, goes to the next model before a stream starts). `OUTAGE` names models or providers that fail before
  the network (`down`, a 503 whose reason "Simulated outage of <id>" is the one error message the traces keep).
  `aiModel(provider, id)` is for a run that pins its model (the CLIs' `--model`).
  Never write a model id in application code.
- `src/lib/web-chat.ts` is the web chat on Vercel's AI SDK (`/api/chat`): `chatTools` (the same registry) and
  `streamChat` (on `modelFor("chat")`). Use the model lists in `providers.ts`;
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
  (`config.isProduction`), never from a missing key: a production build without its signing key refuses every call) and `events.ts` (`documentReceived`, `documentReviewed`, `remindersRequested`, `watchRequested`, `retentionRequested`, made with `eventType` and a Zod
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
- `src/inngest/retention.ts` runs at 03:30 UTC and on `retentionRequested`, one step each: deletes traces older than
  `tracesDays` (90), `ticket_events` older than `measurementsDays` (30) and expired sessions, and empties the `bytes`
  of inbox documents whose run ended over `documentBytesDays` (30) ago (the row and record stay). The windows are
  `config.settings.retention`; a customer may only shorten them. It returns
  `{ traces, measurements, sessions, documents }`.
- `src/lib/rate-limit.ts`: `allow(key, { limit, per })` is a token bucket (the AI routes, through `chatRetryAfter`: 20 per
  5 minutes a visitor, 3 times that an IP); `rateLimiter` is a strict count for hourly caps. Both in memory.
- `src/app/admin/inbox/` is the document inbox. Its actions only send events (`uploadDocuments`, all or nothing;
  `review`; `runReminders`) and return a message when they can't; keep their hourly caps, the page has no login. Never
  show a row's `uploader` or a message's raw recipient: a visitor's id is their identity (`recipientName`). `live.tsx`
  has the client parts: `AutoRefresh` (only while a row `isMoving`) and `EventButton`.
- `src/lib/tracing.ts` records every model call in `traces` (caller, name, prompt version, tokens, dollars, ms, the
  error's name; never text or an error's message): `aiModel()` returns `traced(model)`, and each route, action and
  workflow step that picks a model wraps the call in `withTrace({ caller, name, prompt? }, fn)` (a test checks). Outside
  it nothing is recorded, so scripts need no database. `Session.record` does the terminal's. `recordTrace` never throws.
  `/admin/traces` shows `traceSummary(24)`, which shortens a visitor's id (`callerName`): it is their identity.
- `src/lib/prompts.ts` keeps each prompt's versions (`prompts` table): `versions(name)` (seeds version 1 from the code),
  `addVersion` (0% of the traffic), `setShares` (must add up to 100, else a `SplitError`), `promptAt(label)` and `promptOf(name, caller)`,
  which picks by `bucketOf` (FNV-1a of who they are, modulo 100) and never throws (the code's prompt, `@code`, after
  1.5 s). Don't change `bucketOf`: everyone would switch version. Changing `system-prompt.ts` doesn't change a database
  that has version 1: add a version on `/admin/prompts`.
- `src/lib/eval.ts` scores the chat's prompt: `loadGolden` (`content/eval/golden.json`: `answer`, `escalate`, `refuse`,
  `action` with the tools it `mustCall`, and `safety`; every case of the 3 eval files has a `source`, golden, trace or
  synthetic, and a `smoke` flag for the subset each pull request runs), `answer(question, { system, model })` (the chat's tools by word search, 6 steps), `judge(golden, reply,
model)` (a `mustNotContain` phrase or an empty reply is 0 without the model) and `stats`. The judge knows only the
  criteria, so put the facts in them; a phrase must be one a good refusal never repeats. Calls go to the caller `eval`.
- `src/lib/scoreboard.ts` is the merge gate: `resultOf` (mean, 95% margin, `detectable` noise), `gate(result, last)`
  (fails a hard failure or a mean under `FLOOR`, 0.70; only warns below the last run by more than the noise),
  `record`/`loadScoreboard` (`content/eval/scoreboard.jsonl`, one parsed line a run) and `formatReport`, whose last
  line is `**PASS**` or `**FAIL**` alone: CI reads it.
- `src/lib/route-eval.ts` measures the routes (`npm run routes`): `chatRun` (golden questions, the judge fixed and
  traced as `judge`), `triageRun`, `extractRun`, each a `Run` (model → share right); `measure(task, route, run, model,
runs)` runs it under `<task> <route>` as the `routes` caller and reads `spend()` back. A provider without a key is
  "no key"; a failure is the cell's error, never the table's.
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
  A path outside the sections is "not found", the same as a missing one. `customerSections` comes from
  the customer's file (`faq` and `policies`): all the public web chat and the reply pipeline's researcher may read.
- `src/lib/investigate.ts` is the research agent, one `runAgent` loop: `investigate(question, model, options)` with the
  knowledge tools (every section), `read_url`, `browse_site`, `web_search` (with `BRAVE_SEARCH_KEY`), `save_finding`
  and `write_report`; `web: false` keeps it to the knowledge base. The log is typed `Entry` records (time, no agent)
  and the bill is one `usage`, the browser's model calls included and counted against its limits (15 steps, $0.50,
  300 s). A run cut short returns `partialReport`. It was an analyst with 2 specialist agents; one agent on Haiku
  scored within the noise for 13 times less (D20): a second agent comes back only when an eval shows it helps.
  `/investigate` in `npm run chat` runs it on the provider's small model (`runInvestigation` in `chat.ts`): one line
  per entry (`formatEntry`: clock, `·` thought, `⚙` tool, `✓` finish), then the report and its cost.
- `src/lib/reports.ts` files the research agent's reports on requests (`reports` table, cascade on delete): `saveReport` and
  `latestReport`. `investigateRequest(id)` in `src/app/requests/[id]/actions.ts` runs `investigate` on the request over `customerSections` only (the page has no sign-in, and the web tools share the agent's context), saves, tracks `request_investigated` and calls `refresh()`; keep its per-request limit (3 an hour). It never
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
- `src/lib/documents.ts` files documents as requests: `toRequest` (the team from `teamFor`: the customer's first filing rule for
  the kind and an email's intent, else its default team; an email's urgency is the priority), `fileSource` (a PDF or image by its bytes, `sniff`; 10 MB at most),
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
- `src/lib/mcp.ts` is our MCP client (`connectMcp`, `remote`: https only, `withMcp`: closes on a throw);
  `src/lib/github.ts` connects to GitHub's MCP server with the issues toolset when `githubEnabled()` and holds the
  ticket tools (`githubTools`). `src/lib/tickets.ts` keeps the copy (`tickets`, `syncs`: `pullTickets` asks only for
  what changed); `src/inngest/sync-tickets.ts` pulls it every 15 minutes, one run at a time. `src/lib/filings.ts`'s
  `once(kind, key, write, find)` makes a write once per key: a crashed or lost write is looked up, never repeated
  blindly. Ticket titles are written by others: `find_ticket` marks them as data. See `docs/integrations.md`, D21.
- `src/lib/unified.ts` is the one shape per record: `Ticket` (`fromIssue`, `fromRequest`) and `Contact` (`fromLogin`,
  `fromDocument`), each with the provider's record in `raw`; it runs the rules on the way in. `src/lib/rules.ts` parses
  `content/rules.rules` and the customer's `<id>.rules` when it loads, through `rule-language.ts` (a typo with its line
  and column, a duplicate id or an unknown team stops it); `applyRules(on, record)` returns the
  record and each change. `src/lib/contacts.ts` writes and finds contacts (`keepKnown`: a document's sender only fills
  blanks). `tickets.ts` logs each path's lag in `ticket_events` (`logLag`, `reconcileTickets`, `lagSummary`);
  `POST /api/github-webhook` checks GitHub's signature before it parses. See `docs/data-layer.md`, D22.
- `src/lib/cache.ts` is the in-memory cache: `cached(key, maxAgeMs, fetch)` per caller (500 entries), stale while it
  refreshes, each read logged (`cacheSummary`, the last 1,000). `read_url` keeps a page an hour and says its age.
- `src/lib/browse.ts` is the screenshot loop: `browse(goal, start, model, browser, { maxSteps, on })` sends the
  task, address, actions so far and a PNG, gets one `Action` (a discriminated union, each with a `why`) through
  `Output.object`, and runs it. It ends on `done`, `give_up` or "Stopped after N steps"; a failed action goes
  back to the model as an error. Test it with a fake `Browser`; `src/lib/fixtures/legacy-portal.html` is the
  live test's portal.
