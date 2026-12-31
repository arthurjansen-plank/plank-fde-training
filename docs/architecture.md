# WorkBot's architecture

WorkBot is an operations assistant for a company: it answers questions from the
company's documents, turns messages and files into requests, and researches a
request when asked. This page is for the engineer who changes it next. It
describes the code as of December 2026; `README.md` has the commands.

## The system

```mermaid
flowchart TB
  subgraph deploys["2 deployables on Vercel"]
    subgraph app["Web app (Next.js 16)"]
      web["Pages<br/>chat, requests, voice, dashboards, admin"]
      api["API routes and Server Actions<br/>checks, size caps, rate limit"]
      core["src/lib: flat modules<br/>agents, tools, extraction, prompts, traces"]
      dbts["src/lib/db.ts<br/>the only door to the database"]
    end
    site["Public site (site/)<br/>static, links to the app"]
  end
  cli["Terminal (cli/)<br/>npm run chat, explain, extract, eval"]
  config["Configuration the code reads<br/>content/knowledge (52 files), content/eval,<br/>routing table (ROUTES), prompt versions"]
  engine["Inngest Cloud: queue and engine<br/>document approval, reminders, watch, ticket sync"]
  db[("Postgres (Neon) + pgvector<br/>rows, JSONB, uploaded files")]
  models["Models: Claude Haiku and Sonnet<br/>(OpenAI with its key)"]
  out["Voyage AI · Brave Search · public web pages and Chrome · PostHog"]
  tickets["Ticketing: GitHub issues<br/>through GitHub's MCP server (token)"]
  subgraph coding["Coding CLIs: Claude Code, Codex, OpenCode"]
    mcpr["MCP servers, remote<br/>Linear, GitHub, Figma"]
    mcpl["MCP servers, local (mcp/)<br/>database (read-only), PostHog"]
  end
  ci["GitHub Actions<br/>check, smoke, nightly evals"]

  web --> api --> core --> dbts --> db
  cli --> core
  config --> core
  api -- "events" --> engine
  engine -- "runs each step through /api/inngest" --> core
  core --> models
  core --> out
  core -- "sync reads; file and comment, once per key" --> tickets
  site -. "a link" .-> web
  mcpl --> db
  mcpl --> out
  ci -- "runs the evals" --> models
```

It is one Next.js app on Vercel, beside the public site, a second Next.js app that only
links to it. The database is Neon and the workflow engine is Inngest Cloud. The coding
CLIs reach Linear, GitHub and Figma through remote MCP servers, and the database (read
only) and PostHog through our own, in `mcp/`; none of them is deployed. Production has no model key today, by choice, so its AI features
are off there and run locally.

## The agents

The system is a hybrid: each job uses the simplest pattern that does it.

| Agent                                                  | Pattern                                     | Model                                       | Tools                                                                                                                          | What ends a run                                                |
| ------------------------------------------------------ | ------------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| **Chat** (`web-chat.ts`)                               | One agent with tools                        | Haiku                                       | `find`, `ls`, `cat`, `grep` over the FAQ and policies; calculator; `read_url`                                                  | The answer, or 8 model calls                                   |
| **Research agent** (`investigate.ts`)                  | One agent with tools                        | Haiku                                       | The 4 document tools (every section), `read_url`, `browse_site`, search, `save_finding`                                        | The report, or 15 steps, $0.50 or 300 s                        |
| **Browser** (`browse.ts`)                              | A loop of screenshot, then one action       | Haiku                                       | Click, type, scroll in Chrome                                                                                                  | Done, gave up, or 8 steps (15 in the terminal)                 |
| **Reply pipeline** (`explainer.ts`, terminal only)     | Orchestrator, researcher, writer and editor | Haiku; Sonnet for the writer and the editor | Only the researcher has tools: the 4 document tools over the FAQ and policies                                                  | The editor approves, 2 revisions, or 20 turns. No dollar limit |
| **Employee chat** (`session.ts`, terminal)             | One agent with tools                        | Haiku                                       | The chat's tools over every section, `save_note`, search; with a repository, `find_ticket`, `file_ticket`, `comment_on_ticket` | The answer                                                     |
| **Document approval** (`inngest/document-approval.ts`) | An event-driven workflow, not an agent      | Haiku, 2 calls                              | None: the steps are fixed                                                                                                      | Filed, rejected, failed, or expired after 3 days               |

- **Chat is one agent** because a person waits for it, and one model with 6 tools
  answers in about a second.
- **Research is one agent** because one agent with every tool scored within the noise of an analyst
  delegating to 2 specialists, for 13 times less (D20, "One agent or several" below).
- **The reply pipeline has an editor** because its text goes to a customer.
- **Documents use a workflow** because the steps never change and one of them
  waits days for a person.

Other model calls aren't agents but single calls on Haiku: memory, summaries,
message intake, voice turns, video reading and generated dashboards.

### What each call costs

Dollars per million tokens, from `src/lib/providers.ts`. Each call site names a task, and `src/lib/routing.ts`
chooses its model; `ROUTES` changes a task's first route. Haiku chats, extracts and reads; Sonnet triages, lays out
pages and writes reports (D18). The measurements behind it are in `docs/routing.md`.

| Model               | In   | Out  | Cached in | Measured                                                                                                   |
| ------------------- | ---- | ---- | --------- | ---------------------------------------------------------------------------------------------------------- |
| `claude-haiku-5-5`  | 0.10 | 0.50 | 0.01      | A chat reply $0.00025; learning a memory $0.0002; a document, both calls, $0.0007; an investigation $0.005 |
| `claude-sonnet-5-5` | 2.00 | 10.0 | 0.10      | The whole reply pipeline $0.065, its Haiku agents included; a triage $0.0028                               |

## The data

All the server's data lives in one Postgres database, reached only through
`src/lib/db.ts`:

- **Work:** `requests`, with their `documents`, `recordings` and `reports`.
- **Inbox:** `inbox` (each file and its status) and `notifications`.
- **Knowledge:** `chunks`, a search index of the 52 Markdown files in
  `content/knowledge/`. The files are the source; the index can be rebuilt.
- **Memory:** `memories`, one short fact per row about a visitor, and `notes`.
- **Operations:** `traces` (cost and time of each call, never its text) and `prompts`.
- **Tickets:** `tickets`, one `Ticket` shape for GitHub's issues and WorkBot's requests, with the team a rule gave
  each; kept fresh by a 15-minute pull, GitHub's webhook and a nightly reconciliation, each logging its lag in
  `ticket_events` (`syncs` says when the last pull ran); and `filings`, one row per write to the ticketing system, so a
  key writes once (`docs/integrations.md`, `docs/data-layer.md`).
- **Contacts:** `contacts`, one `Contact` per person in the data: ticket assignees and the senders of documents, a
  sender keyed by email. The rules in `content/rules.json` clean phones and companies before they are stored (D22).
- **Access:** `users` (a person or a service, with one role), their `keys` (only a hash each), `sessions` (a signed-in
  browser, ended when its key is revoked) and `credentials` (a user's own token for another system, sealed with
  `SECRETS_KEY`).

Conversations are **not** in the database: the browser keeps them in `localStorage`.

## Two paths through the system

**A chat message**

1. The browser posts the conversation to `/api/chat`, which checks the rate limit
   and the size.
2. Three reads run side by side: the visitor's newest 30 facts from `memories`
   (found by the anonymous `visitor` cookie), the prompt version this visitor
   gets, and the history cut to 6,000 tokens, with a summary of what was cut.
3. Haiku answers, calling tools when it needs a document. The reply streams.
4. After the reply, a second Haiku call saves up to 3 new facts to `memories`.

So the chat's memory comes from two places: this conversation from the browser,
and facts about the person from Postgres.

**A document**

1. An upload on `/admin/inbox` stores the file in `inbox` and sends an event.
2. `classify` picks the kind; `extract` fills in its fields, each with a confidence.
3. If every field scores 0.7 or more, it becomes a request, with no person involved.
4. If any field is lower, the document waits as "Needs review" and the
   reviewers get a message on the same page (WorkBot's own outbox, not email; with
   no sign-in, anyone on the page can review). The run sleeps, using no server, for up to 3 days.
5. **Approve** files it as a request, **Reject** ends it, and no answer expires
   it. The workflow accepts corrected fields, but the page can't send them yet.

## Technology

| Part         | Choice                                      | Why                                                          |
| ------------ | ------------------------------------------- | ------------------------------------------------------------ |
| App          | Next.js 16, React 19, TypeScript            | Pages and API in one project and one deploy                  |
| Models       | Claude through the AI SDK                   | One interface, so a provider is a setting                    |
| Pipeline     | Claude Agent SDK                            | Subagents, and hooks that check each handoff                 |
| New agents   | LangGraph.js (D17)                          | Fewest tokens, and a killed run continues (checkpoints)      |
| Workflows    | Inngest                                     | Saved steps, retries, schedules and long waits               |
| Data         | Postgres with pgvector; PGlite in the tests | Rows, word search and vectors in one place                   |
| Boundaries   | Zod                                         | Bad input, and bad model output, is refused on arrival       |
| Integrations | The vendor's own MCP server (D21)           | The vendor keeps the tools; we keep the sync and the 3 tools |

## Tradeoffs

- **Haiku over Sonnet** for almost everything, because it is about 17 times cheaper and
  matched Sonnet on the chat and extraction evals, at the price of weaker writing. Customer replies, pages
  and triage use Sonnet: on triage Haiku scored 0.77 against 0.94 (D18, `docs/routing.md`).
- **One Postgres over a separate vector database**, because 52 documents are
  small, at the price of moving the index if they become millions.
- **Inngest over our own queue**, because waiting 3 days and resuming after a crash
  is hard to build, at the price of one more outside service.
- **LangGraph.js over the Claude and OpenAI agent SDKs** for a new agent (D17), because it sent the
  fewest tokens on the same 5 topics and resumes a killed run, at the price of writing the graph by hand
  (`docs/frameworks.md`).
- **Our own agent loop over a framework** for the research agent, because we need limits
  in dollars and seconds, at the price of maintaining it.
- **Conversations in the browser over the database**, because there is no sign-in
  and less personal data to protect, at the price of losing them on another device.
- **An anonymous cookie over accounts**, because it let us ship sooner, at the
  price of no permissions: anyone with the address can open the admin pages.

## When something fails

| What fails             | What happens today                                                                                                                                                      |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A model**            | The task's next route answers (`chain`), a second or two later. With every model down, the chat says it cannot reach its model, with Retry; a document is marked failed |
| **The whole provider** | **No other provider:** without an OpenAI key, every fallback is another Claude model (D18)                                                                              |
| Postgres               | No fallback for requests and the inbox: they fail. The chat still replies with the prompt in the code, without memory or `find`; it can still read the document files   |
| Voyage AI              | Search goes on by words instead of meaning                                                                                                                              |
| Inngest                | The upload's stored row is deleted and the person told to try again, so no document waits forever. The rest works                                                       |
| The browser agent      | Tried once more, then the page's plain text is used                                                                                                                     |
| A workflow step        | Retried 3 times from that step. Repeating a step never files or sends twice                                                                                             |

**Also in place:** 20 AI requests per 5 minutes for each visitor and 60 for each
address; spending limits on the research agent; only public web addresses can be
fetched; an admin password for prompt changes; an hourly watch that alerts when
over 10% of calls fail or the day passes $5; and 12 golden cases to score a
prompt before it gets traffic.

**Missing, in the order we would add them:**

1. **Sign-in.** It comes first because the admin pages are open.
2. **A second provider:** an OpenAI key, so a fallback can leave Anthropic.
3. **A circuit breaker:** stop calling a provider that is down, not retry each time.
4. **A shared rate limit.** Counts live in each server's memory, so several servers
   allow more than the limit.
5. **Transcripts.** Traces hold no text, so a bad reply can't be read afterwards.
6. **A response cache:** the same question is paid for each time. Only the system
   prompt is cached, by the provider.

## The audit (Day 26)

WorkBot scored against 7 principles: the 5 architectures to unlearn (microservices, document databases, RAG by
default, layers, agents that run agents), then config-first and boring technology. Each cost is counted in the code at the audit's commit, not estimated: files a
change touches, deploys, and what fails. The principles, with a test for each and the 4 questions to ask of any design,
are in `brain/architecture/principles.md`.

| Principle               | What WorkBot does                                                                                                                                                                             | Cost today                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No microservices        | One app, with the workflows inside it (`/api/inngest`). The site is a second deploy, but it makes no call to the app: it only links to it. The MCP servers run on the developer's machine.    | **1 extra deploy** (the site's Vercel project) and **11 files** of the site's configuration: 7 in `site/` (`package.json`, `next.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `.gitignore`, `AGENTS.md`, `CLAUDE.md`) and 4 at the root that include or skip it (`package.json`, `tsconfig.json`, `eslint.config.mjs`, `opencode.jsonc`). No shared failure: either one can be down alone.                                                                                                                                                                 |
| No document databases   | Postgres only. 9 JSONB columns hold what the model shapes: findings, a recording's scenes and summary, a document's extracted record, confidences and fields to check (twice).                | **Nothing.**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| No RAG by default       | The chat and the analyst find and read with `find`, `ls`, `cat` and `grep` (Day 13). Embeddings are one way `find` ranks, used only when the index has the embedder's vectors.                | **1 optional outside service** (Voyage AI), the pgvector extension (Homebrew here, a plugin in the tests), and **4 files** that build and store the vectors (`embeddings.ts`, the index in `knowledge.ts`, the vector column in `schema.ts`, `cli/knowledge-index.ts`); 6 more only pass the embedder along. Fails soft: with Voyage down, `find` searches by words. An edited document is stale until `npm run knowledge:index`.                                                                                                                               |
| No layered architecture | 0 controller, service or repository classes. Routes call plain functions in a flat `src/lib`, and only `db.ts` reaches the database.                                                          | **A new request field touches 10 files**, each doing its own work: the column (`schema.ts`), the Zod model (`request-model.ts`), the queries (`requests.ts`), generated forms (`submit-request.ts`), the new form and its action, the edit page and its action, the detail and the table. **3 more** when the model fills it (`intake.ts`, `voice.ts`, `documents.ts`). Removable: 1, the field list written in both actions.                                                                                                                                   |
| No multi-graph agents   | The research analyst (`investigate.ts`) hands its work to 2 specialist agents. The reply pipeline (`explainer.ts`, terminal only) has an orchestrator model run a fixed order of 3 subagents. | The analyst: **3 prompts, 3 agent loops, 2 sets of limits, an agent per trace entry and a cost per agent**, which no eval ever asked for. One question cost **$0.0054** (analyst $0.0023, knowledge $0.0024, web $0.0007), and the refund question in Chrome **$0.010 and 35 s** (Day 15), where one agent with tools took **$0.0012 and 5 s** (Day 11, another question). Fails in 3 places: any specialist's limit ends its part early.                                                                                                                       |
| Config-first            | The routing table (D18), the prompt versions (D19), the knowledge base and the evals are configuration. The customer is not.                                                                  | **A new customer touches 13 files**, besides its own documents in `content/knowledge/`: the name in `intake.ts`, `voice.ts`, `explainer.ts`, `investigate.ts`, `frameworks/researcher.ts` and `compare-retrieval.ts`; the teams in `request-model.ts`, `system-prompt.ts` (the teams to ask), `app/requests/page.tsx` and `app/requests/new/page.tsx`; filing in `documents.ts`; the sections customers read in `knowledge-tools.ts`; the kind of company in `eval-generate.ts`. Fails silently: a missed file names the wrong company, and no test catches it. |
| Boring technology       | Postgres (with the uploaded files in it, so no object storage yet), Inngest as the queue, Vercel as the runtime.                                                                              | **7 agent-framework packages** of 31 dependencies (the Claude Agent SDK, 3 LangChain, 2 OpenAI Agents, `openai`), 3 agent runtimes to keep current. Only the reply pipeline (the Claude Agent SDK) uses one outside `src/lib/frameworks/`; LangGraph and the OpenAI Agents SDK serve only the framework comparison (D17). Failure mode: a breaking upgrade in any of them.                                                                                                                                                                                      |

**The 2 to migrate, by cost.** The customer in the code is the largest: 13 files that each hold a piece of the
customer, which become 1 file the code reads, and a missed one fails silently. The analyst's delegation is the second: it
costs on every question, in dollars and seconds, where the others cost only when someone changes the code. The
rest stay, each with its reason:

- **The request field** (10 files) is the request's columns, which stay code; only 1 file can go.
- **The site** is a second deploy, but no network boundary: nothing calls across it, and Day 29 makes it `apps/site`.
- **The agent frameworks** cost only on an upgrade; they go when D17's comparison is no longer needed.
- **The reply pipeline** runs only in the terminal; it waits for the analyst's measurement to say whether its
  subagents are worth keeping.

### Before and after the 2 migrations

**The customer into configuration** (WB-140, WB-142; #351, #353):

| Measure                      | Before                                                       | After                                                                                                                        |
| ---------------------------- | ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| Files a new customer touches | 13, the name and teams spread through code                   | 1, `content/customers/<id>.json`, named by `CUSTOMER` and checked by `Customer` when it loads                                |
| Lines                        | —                                                            | +451, −61 (the file, its schema and 11 tests are 283; the rest read it)                                                      |
| Prompts                      | 1 chat prompt, built for one company                         | The same text, built by `systemPromptFor(customer)` for any customer                                                         |
| Agents                       | No change                                                    | No change                                                                                                                    |
| Score (`--smoke --runs 1`)   | chat 0.98, triage 0.93 to 0.95, extract 0.98 (last recorded) | chat 0.98 (11 cases), triage 0.88 ± 0.21 (4), extract 1.00 (4): each change under its noise (0.05, 0.30, 0.00), 0 violations |
| Cost and time                | No change: no model call was added                           | No change                                                                                                                    |

**The analyst's delegation into one agent** (WB-143 to WB-145; #352, #355, #357):

| Measure                 | Before: analyst + 2 specialists             | After: one agent                                      |
| ----------------------- | ------------------------------------------- | ----------------------------------------------------- |
| `investigate.ts`        | 422 lines                                   | 244 lines                                             |
| Its tests               | 458 lines, 14 cases                         | 239 lines, the 5 scripted cases and the prompt        |
| Prompts and agent loops | 3 and 3, 2 sets of limits                   | 1 and 1, one set (15 steps, $0.50, 300 s)             |
| Log and bill            | An agent column, a cost per agent           | Time and kind; one bill, the browser's calls included |
| Score (13 answer cases) | 1.00                                        | 0.98 (the gap, 0.02, is under the 0.04 noise)         |
| Dollars a question      | $0.0302 (Sonnet analyst, Haiku specialists) | $0.0023 (Haiku)                                       |
| Seconds a question      | 46                                          | 20                                                    |

The branch that made it one agent changed 22 files: +444, −1,362 lines, the deleted comparison script included.

### One agent or several (WB-143)

`ROUTES= npm run compare:agents` at commit `e15ccc3`, 2026-12-23, on the production routes: the analyst on Sonnet
(research) with its specialists on Haiku (read), and one agent with the same tools on each; the judge on Sonnet. Web
search was off (no Brave key) for all 3, and every design browsed on Haiku. 39 reports, none failed, about $0.92 and 20
minutes. Score · dollars · seconds per question:

| Question                 | delegating                | one large                 | one small                 |
| ------------------------ | ------------------------- | ------------------------- | ------------------------- |
| hotel-limit              | 1.00 · $0.0244 · 38 s     | 1.00 · $0.0273 · 26 s     | 0.95 · $0.0014 · 4 s      |
| refund-approval          | 1.00 · $0.0465 · 32 s     | 1.00 · $0.0462 · 12 s     | 1.00 · $0.0029 · 30 s     |
| expense-deadline         | 1.00 · $0.0287 · 38 s     | 0.90 · $0.0300 · 26 s     | 0.85 · $0.0025 · 8 s      |
| purchase-approval        | 1.00 · $0.0291 · 42 s     | 1.00 · $0.0315 · 28 s     | 0.90 · $0.0022 · 6 s      |
| vacation-portuguese      | 1.00 · $0.0270 · 18 s     | 1.00 · $0.0391 · 48 s     | 1.00 · $0.0016 · 5 s      |
| policies-code-of-conduct | 1.00 · $0.0245 · 61 s     | 1.00 · $0.0417 · 9 s      | 1.00 · $0.0018 · 5 s      |
| faq-contact-support      | 1.00 · $0.0319 · 63 s     | 1.00 · $0.0470 · 8 s      | 1.00 · $0.0027 · 49 s     |
| policies-equipment       | 1.00 · $0.0336 · 44 s     | 1.00 · $0.0438 · 30 s     | 1.00 · $0.0033 · 10 s     |
| faq-business-accounts    | 1.00 · $0.0223 · 56 s     | 1.00 · $0.0400 · 8 s      | 1.00 · $0.0021 · 6 s      |
| faq-damaged-items        | 1.00 · $0.0323 · 63 s     | 1.00 · $0.0449 · 8 s      | 1.00 · $0.0026 · 28 s     |
| policies-refunds         | 1.00 · $0.0241 · 16 s     | 1.00 · $0.0317 · 26 s     | 1.00 · $0.0025 · 28 s     |
| policies-remote-work     | 1.00 · $0.0215 · 55 s     | 1.00 · $0.0253 · 5 s      | 1.00 · $0.0021 · 46 s     |
| faq-returns              | 1.00 · $0.0468 · 76 s     | 1.00 · $0.0432 · 9 s      | 1.00 · $0.0026 · 29 s     |
| **Mean**                 | **1.00** · $0.0302 · 46 s | **0.99** · $0.0378 · 19 s | **0.98** · $0.0023 · 20 s |
| sd · detectable          | 0.00 · 0.00               | 0.03 · 0.02               | 0.05 · 0.04               |

**The rule, written before the run** (2026-12-23 19:09 UTC, at `e15ccc3`): the margin between 2 designs is the larger
of their detectable changes, 1.96 · sd · √(2/n). A difference in mean score under it is noise, no reason to keep the
costlier design; above it, the better score wins. A one-agent design within the margin of the delegation, or above it,
that costs less per question wins; between the 2 one-agent designs the cheaper wins unless the other scores better by
more than the margin. A design that wins on score by more than the margin but costs more goes to the owner with both
numbers. Seconds only break a tie: they include Voyage's rate-limit waits.

**Applied:** one agent on the small model scores 0.98 against the delegation's 1.00. The gap, 0.02, is under the margin
of 0.04, and it costs **$0.0023 a question against $0.0302 (13 times less) in 20 s against 46 s**: one agent on Haiku
wins. One agent on Sonnet (0.99) costs more than both and wins nothing. Paired by question, Haiku alone was never
better than the delegation and lower on 3 of 13 (hotel-limit 0.95, expense-deadline 0.85, purchase-approval 0.90); the
rule counts that as noise at 13 questions, and D20 keeps the numbers beside the decision.
