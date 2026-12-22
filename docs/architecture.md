# WorkBot's architecture

WorkBot is an operations assistant for a company: it answers questions from the
company's documents, turns messages and files into requests, and researches a
request when asked. This page is for the engineer who changes it next. It
describes the code as of December 2026; `README.md` has the commands.

## The system

```mermaid
flowchart TB
  web["Web app<br/>chat, requests, voice, dashboards, admin"]
  cli["Terminal<br/>npm run chat, explain, extract, eval"]
  api["API routes and Server Actions<br/>checks, size caps, rate limit"]
  core["src/lib<br/>agents, tools, extraction, prompts, traces"]
  engine["Inngest<br/>document approval, reminders, watch"]
  db[("Postgres + pgvector")]
  models["Models<br/>Claude Haiku and Sonnet (or OpenAI)"]
  out["Voyage AI · Brave Search · web pages · PostHog"]

  web --> api --> core
  cli --> core
  api -- "events" --> engine
  engine -- "runs each step through /api/inngest" --> core
  core --> db
  core --> models
  core --> out
```

It is one Next.js app on Vercel. The database is Neon and the workflow engine is
Inngest Cloud. Production has no model key today, by choice, so its AI features
are off there and run locally.

## The agents

The system is a hybrid: each job uses the simplest pattern that does it.

| Agent                                                  | Pattern                                     | Model                                       | Tools                                                                                  | What ends a run                                                |
| ------------------------------------------------------ | ------------------------------------------- | ------------------------------------------- | -------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| **Chat** (`web-chat.ts`)                               | One agent with tools                        | Haiku                                       | `find`, `ls`, `cat`, `grep` over the FAQ and policies; calculator; `read_url`          | The answer, or 8 model calls                                   |
| **Research analyst** (`investigate.ts`)                | An orchestrator with 2 specialists          | Haiku                                       | `ask_knowledge_base`, `ask_web`, `save_finding`                                        | The report, or 15 steps, $0.50 or 300 s                        |
| ↳ **Knowledge** and **web** specialists                | An agent the analyst calls as a tool        | Haiku                                       | Knowledge: the 4 document tools, every section. Web: `read_url`, `browse_site`, search | The answer, or 8 steps, $0.20 or 90 s each                     |
| **Browser** (`browse.ts`)                              | A loop of screenshot, then one action       | Haiku                                       | Click, type, scroll in Chrome                                                          | Done, gave up, or 8 steps (15 in the terminal)                 |
| **Reply pipeline** (`explainer.ts`, terminal only)     | Orchestrator, researcher, writer and editor | Haiku; Sonnet for the writer and the editor | Only the researcher has tools: the 4 document tools over the FAQ and policies          | The editor approves, 2 revisions, or 20 turns. No dollar limit |
| **Document approval** (`inngest/document-approval.ts`) | An event-driven workflow, not an agent      | Haiku, 2 calls                              | None: the steps are fixed                                                              | Filed, rejected, failed, or expired after 3 days               |

- **Chat is one agent** because a person waits for it, and one model with 6 tools
  answers in about a second.
- **The analyst delegates** because reading documents and reading the web need
  different tools, and each specialist's long reading stays out of the others' context.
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

| Part       | Choice                                      | Why                                                     |
| ---------- | ------------------------------------------- | ------------------------------------------------------- |
| App        | Next.js 16, React 19, TypeScript            | Pages and API in one project and one deploy             |
| Models     | Claude through the AI SDK                   | One interface, so a provider is a setting               |
| Pipeline   | Claude Agent SDK                            | Subagents, and hooks that check each handoff            |
| New agents | LangGraph.js (D17)                          | Fewest tokens, and a killed run continues (checkpoints) |
| Workflows  | Inngest                                     | Saved steps, retries, schedules and long waits          |
| Data       | Postgres with pgvector; PGlite in the tests | Rows, word search and vectors in one place              |
| Boundaries | Zod                                         | Bad input, and bad model output, is refused on arrival  |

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
- **Our own agent loop over a framework** for the analyst, because we need limits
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
address; spending limits on the analyst; only public web addresses can be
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
