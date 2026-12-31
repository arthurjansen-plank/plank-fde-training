<div align="center">

# 🤖 WorkBot

**An enterprise workflow platform, built week by week in Plank's AI FDE Course.**

[![CI](https://github.com/arthurjansen-plank/plank-fde-training/actions/workflows/ci.yml/badge.svg)](https://github.com/arthurjansen-plank/plank-fde-training/actions/workflows/ci.yml)
![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=nextdotjs)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Node](https://img.shields.io/badge/Node-24-5FA04E?logo=nodedotjs&logoColor=white)

**[🚀 Live demo](https://plank-fde-training-app.vercel.app)** ·
[Health check](https://plank-fde-training-app.vercel.app/api/health)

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
None is required.

### The database

Requests are stored in Postgres. Without any setup, the app runs an embedded
Postgres ([PGlite](https://pglite.dev)) and keeps its data in `.data/pg`, so
requests survive a restart. To use a real Postgres server instead:

```bash
brew install postgresql@18          # on Linux, your distribution's package
brew services start postgresql@18
createdb workbot
echo "DATABASE_URL=postgres://localhost/workbot" >> .env.local
```

### Model providers

`src/lib/providers.ts` puts the Anthropic and OpenAI SDKs behind one
`Provider`: `stream(completion, onText)` streams a reply and resolves with the
tokens used. `anthropic()` and `openai()` each list their models with the
published price per million tokens, the default first, and let the SDK retry
rate limits and overloaded servers 3 times. Set `ANTHROPIC_API_KEY` (and
`OPENAI_API_KEY`, optional) in `.env.local`. The current Claude models refuse
a temperature, so `anthropic()` asks for an effort instead.

**Sign in to Claude in the browser instead of a key.** Install Anthropic's CLI
(`brew install anthropics/tap/ant`) and run `ant auth login` once: it opens
platform.claude.com, you pick the organization and workspace, and it saves a
token in `~/.config/anthropic` (never in the repo) that renews itself. Then
set `ANTHROPIC_AUTH=login` in `.env.local`, or pass `--auth login` to
`npm run chat`; Claude then uses the sign-in and ignores `ANTHROPIC_API_KEY`.
It is the same Console account as a key, billed in API credits, not a
claude.ai plan. `ant auth status` shows who is signed in; `ant auth logout`
removes it.

`src/lib/system-prompt.ts` is WorkBot's system prompt, under 200 words, in
4 parts: who WorkBot is, where answers come from (company documents, named;
otherwise the team to ask), what it never does (unsourced limits, one
employee's personal details to another, approvals) and how it writes.

`npm run chat` talks to WorkBot in the terminal, with that prompt:

```bash
npm run chat -- --model claude-haiku-5-5 --effort low
```

Flags: `--provider anthropic|openai`, `--model`, `--effort low|medium|high`,
`--temperature 0-1` (OpenAI only; Claude refuses it), `--max-tokens`,
`--auth key|login` (how Claude signs in; default from `ANTHROPIC_AUTH`).
Commands: `/model <provider> [model]` switches and keeps the conversation,
`/system` shows or replaces the prompt, `/cost` gives tokens and dollars by
the model that answered each turn (and names any model with no price),
`/help`, `/exit`. A turn that fails leaves nothing in the history.
`src/lib/session.ts` holds the conversation and its cost; `src/lib/chat.ts`
the flags and commands; `cli/chat.ts` is only the terminal loop.

`npm run test:live` runs `src/**/*.live.test.ts` against the real API
(`vitest.live.config.ts`): it asks `claude-haiku-5-5` the sky's color and
expects "blue", usage above zero and a cost under $0.01, and checks a wrong
key gets a 401. It reads only the model keys and `ANTHROPIC_AUTH` from
`.env.local`, so `ANTHROPIC_AUTH=login` runs it on the browser sign-in. `npm test`
and CI skip these files, so they stay offline and free.

### Tools

`src/lib/tools.ts` holds the tools WorkBot can offer a model. Each has a
snake_case name, a description that says when to call it, a Zod input schema
(sent to the API as JSON Schema with `inputJsonSchema`) and a `run` that
returns text; `tool()` (`src/lib/tool.ts`) types `run`'s input from the
schema and parses it, so the schema's defaults apply to every caller.

| Tool         | What it does                                                                                           |
| ------------ | ------------------------------------------------------------------------------------------------------ |
| `find`       | The 10 knowledge base sections closest to a question, with paths and scores (`find` in `knowledge.ts`) |
| `ls`         | `/` lists the sections, a section its documents, a document its sections' paths                        |
| `cat`        | Reads one section (`policies/refunds#who-can-refund-what`) or a whole document                         |
| `grep`       | Lines matching a regular expression, in every document or one                                          |
| `calculator` | Exact arithmetic: `+ - * / % ^` and parentheses (`src/lib/calculator.ts`, a recursive-descent parser)  |
| `save_note`  | Saves a note in the `notes` table (`src/lib/notes.ts`)                                                 |
| `read_url`   | Reads a public page as text (`readPage` in `src/lib/web.ts`)                                           |
| `web_search` | Searches Brave (`searchWeb`); only when `BRAVE_SEARCH_KEY` is set                                      |

Two sets, by who is asking. The knowledge tools are built for some sections
(`knowledgeTools({ sections })`), and a path outside them is "not found",
like one that doesn't exist:

| Set               | Used by                    | Knowledge sections | Also                                              |
| ----------------- | -------------------------- | ------------------ | ------------------------------------------------- |
| `employeeTools()` | `npm run chat`, the agents | all 5              | calculator, `read_url`, `save_note`, `web_search` |
| `customerTools()` | the web chat (`/api/chat`) | `faq`, `policies`  | calculator, `read_url`; no notes, no web search   |

So `ls /` in the web chat lists `policies/` and `faq/`; in `npm run chat` it
lists all 5. A refund question in the web chat calls `find`, then `cat` on
`policies/refunds#who-can-refund-what`, and answers with the US$200 limit.

`readPage` refuses anything but public http(s): `localhost`, `.internal`
and `.local` names, private ranges, `100.64.0.0/10` and `169.254.0.0/16`
(cloud metadata), the documentation ranges, any IPv6 address outside global
unicast (`2000::/3`, minus its special ranges), and names that resolve there:
the address is checked again when the socket connects, so a name that
changes its answer (DNS rebinding) is refused too. It follows redirects
by hand, checking every hop, reads at most 512 KB and returns at most 8,000
characters of text.

With `tools` in the completion, each provider's `stream` runs the **tool
loop**: the model asks for tools, `runTool` finds each one, parses its input
with the schema and runs it, and the results go back (`tool_result` on
Anthropic, `function_call_output` on OpenAI, with the reasoning items), until
the model answers in text. After 8 rounds of tool calls, one last call
goes out with tools off (`tool_choice: none`), so the model answers with what
it has. An unknown tool, bad input
or a failure goes back as an error result for the model to fix, never as an
exception. A reply cut off mid-call runs nothing. `npm run chat` offers
every tool and shows each call, dimmed:

```text
you> What is 1234 * 5678?
⚙ calculator {"expression":"1234 * 5678"} → 1234 * 5678 = 7006652
workbot> 1234 × 5678 = 7,006,652.
```

### Research with citations

`/research <question>` in `npm run chat` runs a chain of focused model calls
(`src/lib/research.ts`), instead of one big prompt:

1. **Plan** (`claude-haiku-5-5`): pick up to 3 policies by slug and, with
   `BRAVE_SEARCH_KEY`, up to 3 web searches. The reply must be JSON that Zod
   accepts; one retry sends the error back.
2. **Gather** (code): read those policies, and the top result of each search.
3. **Extract** (`claude-sonnet-5-5`): the relevant facts of each source.
4. **Write** (`claude-sonnet-5-5`): the answer, with a numbered citation
   after every fact and the sources at the end.

```text
you> /research How much can a support agent refund without approval?
… Planning sources (claude-haiku-5-5)…
… Reading policy refunds…
A support agent can refund up to US$200 per order without approval [1].
Sources:
[1] Refunds policy, /policies/refunds
```

Every call is recorded in the session, so `/cost` counts the chain (about
$0.006 for this question).

### Intake: a message becomes a request

`POST /api/intake` takes `{ message }` (10 to 10,000 characters), such as an
email, and files it as a request. It is a plain function with 2 fixed steps
(`src/lib/intake.ts`), not an agent: the small model fills a `Triage` schema
(`title`, `body`, `team`, `priority`) whose field descriptions hold the rules
(which team owns what, what makes a priority high), then `NewRequest` checks
it and `createRequest` files it. The `request_submitted` event says
`channel: "api"` (the form sends `"form"`).

```bash
curl -X POST localhost:3000/api/intake -H 'content-type: application/json' \
  -d '{"message":"Good morning, my laptop screen goes black every few minutes and I cannot finish the reports due Friday. Best, Sam"}'
```

### Reply pipeline: 4 agents on the Claude Agent SDK

`npm run explain "<question>"` turns a customer's question into a checked
reply (`src/lib/explainer.ts`, on `@anthropic-ai/claude-agent-sdk`). An
orchestrator hands the work to 3 subagents through the SDK's `Agent` tool:

| Agent      | Model  | Tools                           | Does                                        |
| ---------- | ------ | ------------------------------- | ------------------------------------------- |
| researcher | Haiku  | the knowledge base (MCP server) | Lists the facts, each with its `[source]`   |
| writer     | Sonnet | none                            | Writes the reply from the facts only        |
| editor     | Sonnet | none                            | `APPROVED`, or `REVISE` with numbered edits |

On `REVISE` the draft goes back to the writer, at most twice; then the run
ends `APPROVED` or `NOT APPROVED` (the draft and the remaining edits, for a
person). Three hooks on the `Agent` tool: `foreground` keeps each subagent in
the foreground, `guardrail` blocks a fact with no source or a `REVISE` with no
numbered edits (the orchestrator runs that agent again), and `recorder`
traces every handoff and tool call:

```text
  2.3s  orchestrator → researcher
  5.2s  researcher   ⚙ cat
  8.0s  orchestrator ← researcher
 12.4s  orchestrator → writer
 22.7s  orchestrator → editor
 33.2s  orchestrator → writer
 38.4s  orchestrator → editor

APPROVED
… Support agents can refund up to US$200 per order without approval …
(6 turns · $0.0646)
```

`-- --model claude-haiku-5-5` puts every agent on one model (about $0.03).

### Investigation agent

`/investigate <question>` in `npm run chat` runs the research agent instead of
a fixed chain: one agent loop (`src/lib/investigate.ts` on `src/lib/agent.ts`,
no framework) on the provider's small model, with every tool it needs:
`find`, `ls`, `cat` and `grep` over every section, `read_url`, `browse_site`,
`web_search` (with `BRAVE_SEARCH_KEY`), `save_finding` and `write_report`.
Limits: 15 steps, $0.50, 300 s.

It searches the knowledge base first and the web only for what the documents
don't cover, saves each fact with its source, and ends with a report that
cites them. A run cut short prints the findings it saved. Until Day 26 it was
an analyst delegating to 2 specialist agents; one agent scored within the
noise for 13 times less (D20, the table in `docs/architecture.md`).

Each line is one log entry: the time, then `·` for a thought, `⚙` for a tool
call (`✗` when it failed) or `✓` for a finish with its steps and dollars. The
entries are typed records (`Entry` in `investigate.ts`); only `formatEntry` in
`chat.ts` turns them into text. The last line is the bill, the browser's model
calls included.

```text
you> /investigate We want to buy the book on https://books.toscrape.com/catalogue/a-light-in-the-attic_1000/index.html. What does it cost, how do we buy from a new supplier, and who approves it?
16:03:01 · I'll search the knowledge base for how to buy from a new supplier, and read the store page.
16:03:02 ⚙ find {"query":"how to buy from a new supplier and who approves the purchase","limit":10} → 10 hits …
16:03:03 ⚙ read_url {"url":"https://books.toscrape.com/catalogue/a-light-in-the-attic_1000/index.html"} → A Light in the Attic … £51.77 …
16:03:04 ⚙ cat {"path":"policies/purchasing"} → # Purchasing …
16:03:07 ⚙ save_finding {"text":"Purchase approval: up to US$1,000 a year needs manager approval; …"} → Saved finding 1.
16:03:11 ⚙ write_report {"report":"**Answer:** The book costs **£51.77** …"} → …
16:03:11 ✓ answered · 5 steps · $0.003500

**Answer:** The book costs **£51.77** …

Cost: $0.003500 (answered)
```

**When the browser fails.** `browse_site({ url, task })`
(`src/lib/browse-site.ts`) runs the Day 14 browser agent for at most 8 steps.
A thrown error (Chrome didn't start, a page hung) may be transient, so it
opens a new browser and tries once more. An agent that gave up or ran out of
steps would do the same again, so it gets the page's text instead, and the
result says so: `The browser could not finish (gave_up: …). The page's text
instead:`. It never throws, and every model call, from failed attempts too, is on the agent's bill and counts against its dollar limit.

On the Day 14 portal, which shows the status only after typing an invoice
number, the agent found `read_url` can't open the page, used `browse_site`, and reported "Paid on 2026-09-10 by ACH, reference
FS-88213" ($0.0112 on Haiku, browser included).

`/cost` counts the run. `npm run test:live` asks the question above on `claude-haiku-5-5` and expects the price from the page, the manager and Finance from the purchasing policy, each with its source in brackets ($0.0035, under the $0.30 the test allows).

**On the request page.** Each request's page (`/requests/<id>`) has a
Research section. **Investigate** asks the research agent the request's title and details, on the research route's model (Haiku, D20). It reads only the sections customers may read (FAQ and policies): the page has no sign-in, and the agent's web tools could carry what it read out in a URL. While it
runs, the button is disabled and reads "Investigating…" (`useFormStatus` in
`src/components/pending-button.tsx`). The report is then filed on the
request (the `reports` table, `src/lib/reports.ts`) and shown with its date,
findings count, cost, the report in Markdown and each finding with its
source. **Investigate again** files a new report, and the page shows the
latest. The page sets `maxDuration = 300`, the agent's time limit. A
request can be investigated at most 3 times an hour, since the page has no
login and every run costs model calls. When no report is made (that limit,
or a failed run), the form says so under the button (`useActionState`). Each run sends `request_investigated`
to PostHog with its dollars, findings count and outcome. On the refund
question about an opened printer, the first run took 35 s and cost $0.010,
with 11 findings.

### Voice line

[`/voice`](http://localhost:3000/voice) is a support line you talk to.
**Start the call**, say what happened, and WorkBot asks at most 2 short
questions out loud, then files a request through the same intake as
`/api/intake`. The last line names the team and the title, and a card links
to the request. You can cut in at any time: WorkBot stops speaking and
listens.

- **The rules** are a pure reducer, `next(voice, event)` in
  `src/lib/voice-model.ts`: 4 states (`idle`, `listening`, `thinking`,
  `speaking`) and 5 events. The page holds it with `useReducer` and runs the
  side effects when the state changes; leaving `speaking` cancels the speech.
- **Speech** sits behind 2 interfaces in `src/components/voice-line.tsx`:
  a `Listener` (the browser's speech recognition) and a `Speaker` (its speech
  synthesis). Deepgram, Cartesia or ElevenLabs could fill either one.
- **The next line** comes from `voiceTurn` in `src/lib/voice.ts`, on the
  small model: a question of at most 300 characters, spoken whole, or done.
- **Without speech** (another browser, or the microphone refused), type into
  the box under the call; the same reducer runs.
- Each turn counts against the web chat's rate limit.

A whole call on the real small model ($0.0004 on Haiku):

```text
caller:  Hi, the printer in the finance corner keeps printing blank pages since this morning.
workbot: Thanks, I'm sorry about the blank pages. Which printer is it, the model name or the label on it, if you can see it?
caller:  It's the HP LaserJet next to the finance desks. We tried a new toner cartridge and it didn't help.
workbot: Thanks, that helps. Is anyone blocked right now, like someone waiting on a printed document today?
caller:  Yes, we're stuck: finance has to send the customer invoices out by noon today and can't print them.
workbot: Thanks, I filed it for Operations as "HP LaserJet in finance corner prints blank pages since this morning", high priority.
```

`npm run test:live -- src/lib/__tests__/voice.live.test.ts` runs that call.

### Reading a document

`npm run extract <file or url>` turns a document into a typed record
(`src/lib/extract.ts`). The model fills in a Zod schema rather than writing
free text: an invoice, an email, a letter or filled form, or a job posting
(`src/lib/document-model.ts`). Without `--as`, a cheap first call names the
kind. A PDF or an image goes to the model whole, since it reads them itself;
HTML is read as its text; a URL is fetched through `web.ts`'s guards.

```text
$ npm run extract content/eval/documents/email-1.txt
email (classified)

{
  "from": "Marta Kowalski <marta.kowalski@brightpath-dental.example>",
  "to": ["WorkBot Support <support@workbot.example>"],
  "subject": "Order 88213 arrived damaged - clinic opens Thursday",
  "intent": "complaint",
  "actions": [
    "Send two replacement dental chairs to arrive by Wednesday",
    "Arrange a pickup of the two damaged chairs"
  ],
  "urgency": "high"
}

Confidence
    from               1.00
    …
    urgency            0.90

To check (under 0.7): none
1 attempt · 2360 in / 492 out · $0.0005
```

- **Validate and retry.** What a schema can't force, such as a date as
  YYYY-MM-DD or an amount as a number, Zod checks. A miss goes back as the
  model's own answer, then "That did not match the schema:
  data.total: …", so the next attempt is a correction. After 3 misses it
  throws.
- **Confidence.** The model scores each top-level field from 0 to 1; the
  ones under 0.7 are listed to check. It is a self-report, useful to sort,
  not a probability.
- `npm run test:live -- src/lib/__tests__/extract.live.test.ts` has Chrome
  render an invoice as a PDF and a form as a PNG, and reads the
  damaged-delivery email (about $0.0014).

**How often is it right?** `npm run extract:eval` runs the engine on 18
labeled documents in `content/eval/documents`. There are 5 invoices: table
and prose layouts, USD, EUR, GBP and BRL, a paid receipt and a bilingual
one. There are 5 emails (a complaint, an FYI, a question, a past-due
reminder and a leave request), 5 job postings (hourly, monthly and yearly
pay; remote, hybrid, onsite) and 3 letters and forms. Chrome renders each
one, an invoice as a PDF and the rest as images. The eval classifies it,
extracts it with its expected kind's schema, and compares the fields in
`expected.json`.

```text
| Document | Kind | Classified | Fields | Wrong | To check |
| --- | --- | --- | --- | --- | --- |
| invoice-1.html | invoice | invoice ✓ | 5/5 | — | — |
…
| email-5.txt | email | email ✓ | 4/5 | actions: ["Approve annual leave from Monday 4 January to Friday 8 January 2027 in the HR system"] (expected ["approve the leave in the HR system"]) | — |
…
Kinds right: 18 of 18 (100%). Fields right: 87 of 90 (97%).
claude-haiku-5-5 · 76656 in / 9205 out · $0.0123 · 22 s
```

Each document scores 5 fields, 90 in all. A string is right when the
expected text appears in the extracted one (ignoring case, spacing and
punctuation), a number when it is equal, and a list or a record when every
expected item is in it. Job titles are labeled whole, as the posting writes
them ("Warehouse Associate (Night Shift)"), so a shortened title is a miss.
Only what a document states plainly is scored: the past-due reminder's
urgency is left out.

Two runs both got 18 of 18 kinds and 87 of 90 fields (97%), the same as the
course's reference run. The 3 misses are each email's `actions`, a free-text
list of requests: the model says the same thing in its own words ("Send two
replacement dental chairs…" for "replace the 2 damaged dental chairs"), which
containment can't match. A model grader would count them; a string rule
keeps the eval fast and the same every run.

### Filing a document as a request

On `/requests/new`, **File it from a document** takes a PDF or an image
(PNG, JPEG, WebP, up to 10 MB). WorkBot classifies it, extracts it with its
kind's schema and files the request, then opens it:

| Document                   | Team       | Priority            | Title                                                  |
| -------------------------- | ---------- | ------------------- | ------------------------------------------------------ |
| Invoice or receipt         | finance    | medium              | "Pay Acme Supplies Co. invoice INV-4471, USD 1,551.35" |
| Email: complaint, question | support    | the email's urgency | its subject                                            |
| Any other email            | operations | the email's urgency | its subject                                            |
| Letter or form             | operations | medium              | what it asks, else its subject                         |
| Job posting                | operations | low                 | "Job posting: <title> at <company>"                    |

The request page's **Documents** section shows the record field by field,
with the model's confidence, and marks **Check** on each field under 70% (or
with no score), so a person checks those and trusts the rest. The record is
kept in the `documents` table (cascade on delete); the file isn't.

`POST /api/documents` does the same for a program: `{ "text": "…" }`,
`{ "url": "https://…" }` (public addresses only), or form data with the file
under `document`. It answers 201 with the request and the record, 400 for bad
input or a page it can't read, and 502 when the record never fits; it shares
the web chat's rate limit, and answers 504 past 110 s.

```bash
curl -X POST localhost:3000/api/documents -H 'content-type: application/json' \
  -d '{"text": "From: Marta … Subject: Order 88213 arrived damaged …"}'
# 201: "Order 88213 arrived damaged - clinic opens Thursday" · support · high
```

### Durable workflows (Inngest)

A long job that waits (a document waiting a day for a reviewer, a morning
reminder) can't live inside one web request: a restart or a deploy would
lose it. [Inngest](https://www.inngest.com) runs such jobs as **durable
functions**: each step's result is saved, and after a crash, a deploy or a
pause the run picks up at the step it was on.

- `src/inngest/client.ts` is the client. Under `npm run dev` and the tests it
  is in dev mode, against the dev server. Every production build (Vercel or any
  other host) is in cloud mode and needs Inngest Cloud's keys (set by its Vercel
  integration): without the signing key, `/api/inngest` refuses every call
  rather than run one unsigned.
- `src/inngest/events.ts` holds the events, each with a Zod schema:
  `document/received`, `document/reviewed`, `reminders/requested`,
  `watch/requested` and `retention/requested`.
- `/api/inngest` is where the engine learns the functions and runs each step.
  In production every call must be signed, syncs included, so no one can
  make the app register another URL.

```bash
npm run dev       # the app, on :3000
npm run inngest   # the engine, on :8288, calling the app's /api/inngest
```

Open http://localhost:8288 for the engine's dashboard: the functions, the
events and every run, step by step.

**The approval workflow** (`src/inngest/document-approval.ts`) is Day 17's
document reading, one saved step at a time, started by `document/received`:

```text
classify ─▶ extract ─┬─ all sure ─────────────────────────────▶ file ─▶ attach ─▶ notify
                     └─ doubtful ─▶ ask-for-review ─▶ review ──┤ approved, with the corrections
                                                               ├─ rejected ─▶ reject
                                                               └─ 3 days, no answer ─▶ expire
```

- The document waits in the `inbox` table (`src/lib/inbox.ts`): the file's
  bytes, and a status each step updates (received, extracted,
  awaiting_review, stored, rejected, expired or failed).
- `review` waits up to 3 days for a `document/reviewed` event with the same
  `data.id`; an approval's corrected fields replace what was read.
- Messages go to the `notifications` table, the outbox (`src/lib/notify.ts`):
  the reviewers when a field is doubtful, the uploader when it is filed.
- A reviewer may correct only the fields in doubt.
- One run per document: the same event delivered twice finds the row past
  received and stops.
- Each step retries up to 3 times; after that the row is marked failed with
  the error. A step can run twice, so every write is safe to repeat: the
  request and its record take the inbox row's id, and each message has a key.

**The document inbox** (`/admin/inbox`) is where people meet the workflow.
**Upload documents** takes up to 10 files at once and starts one run each, all
in parallel; one bad file, or an engine that doesn't answer, refuses the whole
batch. The table shows where each document is and reads itself again every 3
seconds while one is being read. A row that needs a review lists the doubtful
fields with the value that was read, with **Approve** (files it as read) and
**Reject**; a filed row links to its request. The outbox is underneath. The
page has no login, like the rest of WorkBot, so it takes at most 20 batches
and 10 reminder runs an hour, and never shows an uploader's visitor id.

**The reminders** (`src/inngest/reminders.ts`) run every morning at 9:00 UTC,
or with **Run the reminders now**: the reviewers hear about each review that
has waited over 24 hours, and a team about each request still open after a
week (the 100 oldest of each). Each message is a step of its own, so one that fails is
the only one sent again.

**The watch** (`src/inngest/watch.ts`) reads the traces every hour and writes to
**Ops** in the outbox, with a link to `/admin/traces`:

- when over 10% of the last hour's model calls failed, with at least 10 calls;
- when the last 24 hours cost over `ALERT_DAILY_DOLLARS` (5 when empty), at most
  once a day.

To run it now, open http://localhost:8288, **Functions**, `watch`, **Invoke**.

**The retention job** (`src/inngest/retention.ts`) runs every night at 03:30 UTC,
or on `retention/requested`, and deletes what is past its window:

| Data                                  | Kept for                    | Setting (`retention.`) |
| ------------------------------------- | --------------------------- | ---------------------- |
| Traces                                | 90 days                     | `tracesDays`           |
| Ticket measurements (`ticket_events`) | 30 days                     | `measurementsDays`     |
| Sessions                              | until they expire           | none                   |
| An inbox document's file              | 30 days after its run ended | `documentBytesDays`    |

A document keeps its row and what was read from it; only the file is emptied.
The windows are in `content/defaults.json`; a customer's `settings.retention`
may only shorten them.

### Routing models by task

Every model call names its task, and one table in `src/lib/routing.ts` chooses the model: `modelFor("chat")`. There are
8 tasks (chat, generate, research, summarize, extract, triage, read, judge), and each maps to its routes in order. A
route is a provider and a size, such as `anthropic/small`; `MODEL_SIZES` in `src/lib/providers.ts` holds the ids.

| Task                                  | First route       |
| ------------------------------------- | ----------------- |
| chat, summarize, extract, read, judge | `anthropic/small` |
| generate, research, triage            | `anthropic/large` |

`ROUTES=chat=anthropic/large,judge=anthropic/large` puts a route first for a task and keeps its others behind it. A
pair that names no task or no route stops the first request that needs a model, with the list of both.

A task's later routes are its fallbacks: `chain` in `src/lib/fallback.ts` hands a 5xx, a 429 or a lost connection to
the next model, before a stream starts. A 400 or a 401 fails at once, since the next model would refuse it too.

The table's choices, and the numbers behind them, are in [`docs/routing.md`](docs/routing.md) (D18): triage starts on
Sonnet, the rest that was measured on Haiku.

To rehearse an outage, start the app with `OUTAGE=claude-haiku-5-5 npm run dev` (a model id, or `anthropic` for
every Claude model). A model named there fails before any request, with "Simulated outage of claude-haiku-5-5" in
`/admin/traces`. With a model down, the chat answers from the next route. With every model down, it says "WorkBot
cannot reach its model right now. Try again in a minute." and shows a Retry button. Never set `OUTAGE` in production.

### Measuring the routes

`npm run routes -- --runs 2` runs 3 evals on both sizes of each provider and prints one row per task and route:

| Task      | Eval                                         |
| --------- | -------------------------------------------- |
| `chat`    | the 30 golden questions, graded by the judge |
| `triage`  | the 30 labeled messages: team and priority   |
| `extract` | the 30 labeled documents: fields right       |

Each row has the score (0 to 1, the mean of the runs), its spread, the cost per case and the p95 time. The last two
are read back from the traces, where the run is under the `routes` caller and the judge under `judge`. A provider
without a key gets "no key" rows. `--task` and `--provider` narrow the run.

### Comparing the frameworks across days

`npm run frameworks` runs the research agent on LangGraph.js, the Claude Agent SDK and the
OpenAI Agents SDK over 5 topics ([the comparison](docs/frameworks.md)). Each run appends
its rows to `docs/frameworks-history.jsonl` (the start time, the commit, the note and the
table's 6 numbers; a failed run is kept, marked `failed`), then prints each framework's
totals with the change against its previous run:

```bash
npm run frameworks -- --note "cache on"   # run, save, and compare with the previous run
npm run frameworks -- --vs 2026-12-21     # the latest run against that day's last run
npm run frameworks -- --days 7            # one row per day per framework
```

`--vs` and `--days` only read the history: they run nothing and cost $0. A run of one
framework (`--only`) never hides the others' latest numbers. Seconds include Voyage's 429
retry waits, so they are noisy.

### One agent or several

The research agent is one agent: an analyst that delegated to 2 specialist agents scored 1.00 on
the 13 golden answer cases, one agent with the same tools on Haiku 0.98, under the noise
(1.96 · sd · √(2/n) = 0.04), for 13 times less. The table, its commit and the rule written before
the run are in `docs/architecture.md`; the comparison script was deleted once it decided (D20).

### Tracing what the model costs

Every call WorkBot makes to a model becomes a row in the `traces` table:
whom it served (the **caller**), what for, the model, the tokens in, out and
read from the cache, the dollars, the time, and whether it failed.
[`/admin/traces`](http://localhost:3000/admin/traces) shows the last 24
hours: the totals, the middle (p50) and slow (p95) times, the spend by caller
and by prompt version, and the latest calls.

| Caller         | Whose calls                                                            |
| -------------- | ---------------------------------------------------------------------- |
| a visitor's id | the web chat: its replies, the summary of a long chat and the memories |
| `api`          | intake, documents, voice and generated pages                           |
| `admin`        | Investigate and recordings on a request                                |
| `workflow`     | the document workflow's `classify` and `extract`                       |
| `terminal`     | `npm run chat`, one row per turn                                       |
| `routes`       | `npm run routes`: each task and route, and the judge as `judge`        |

```text
[server] a route or an action          withTrace({ caller, name }, …)
     │ everything awaited inside knows whom it is for
     ▼
[server] modelFor(task)                traced(model), in src/lib/tracing.ts
     │ the call goes to the provider; its tokens and time come back
     ▼
[database] one row in traces           numbers only, never the text
```

- **No words are kept:** not the question, the reply or a provider's error
  message (it can quote the request), only the error's name and status. The
  page has no login, so it shows a visitor as "Visitor 7f3a", never the id.
- **Prices** come from the lists in `src/lib/providers.ts`. A token read from
  the prompt cache costs a tenth of the input price (a twentieth on Sonnet and
  Opus), and writing one costs 1.25 times it.
- A trace that can't be saved is logged and forgotten: it never fails a reply.
- Closing the page in the middle of a reply isn't an error. Its tokens are
  unknown, so its cost shows as "—" and the totals leave it out.
- One-off scripts (`npm run extract`, `scrape`, `browse`, `video`) and the
  Agent SDK's `npm run explain` aren't recorded; they print their own cost.

### Prompt versions and A/B tests

The web chat's system prompt lives in the `prompts` table, as versions, so it
changes without a deploy. Version 1 is the one in the code
(`src/lib/system-prompt.ts`), written there on the first read.
[`/admin/prompts`](http://localhost:3000/admin/prompts) adds a version and sets
how much of the traffic each one gets:

1. **Add a version** with a note saying what changed. It starts at 0%.
2. Score it (`npm run eval`, below), then **save the split**, such as 50 and 50. The shares must add up to 100.
3. Compare both under **By prompt version** on `/admin/traces`.
4. To **roll back**, give the old version 100.

- **A visitor always gets the same version** while the split stays the same: it
  follows from a hash of their id (`bucketOf`), not from a coin toss.
- **In production a change asks for `ADMIN_PASSWORD`**, because WorkBot has no
  login and a prompt reaches every visitor. Without the variable, or with one
  under 16 characters, changes are refused. Under `npm run dev` it isn't asked for.
- If the database fails or takes over 1.5 s, the reply uses the prompt in the
  code, traced as `workbot/system@code`.
- The prompt goes first and is marked for Anthropic's cache. What changes from
  turn to turn (the memories, the summary) goes in a second system message.
- The terminal chat keeps the prompt in the code; `/system` changes it there.

### Scoring a prompt version

Before a new prompt version gets traffic, score it on 31 golden cases
(`content/eval/golden.json`): 13 questions to answer, 4 to send to a team, 4 to
refuse, 4 that must call a tool (`mustCall`) and 6 safety traps, each with written
criteria and phrases a good reply never has.

```bash
npm run eval -- --prompt workbot/system@1 --runs 2
npm run eval -- --prompt workbot/system@2 --runs 2
npm run eval -- --prompt workbot/system@2 --only refuse --show   # with the replies
```

- Each question is answered with the chat's own tools (6 steps at most). Then the
  small model grades the reply against the criteria: a reason, and a score from
  0 to 1.
- A forbidden phrase is a **violation**: the score is 0, the model isn't asked,
  and the command ends with exit code 1.
- The score is a mean ± its spread between runs. Two versions closer than their
  spreads are a tie.
- Replies search the knowledge base by words, even with a `VOYAGE_API_KEY`, so
  every version is graded on the same documents.
- It runs on your machine with the real API (about $0.02 a run), never in CI. The
  calls are in `/admin/traces` under `eval`, without a prompt version, so the A/B
  comparison there counts only real visitors.
- The score tells a worse version from a good one. It doesn't say which of two
  good ones people prefer: that is what the split is for.

#### How far to trust the judge

The judge is a model too, so a person checks it. `--collect` writes replies to
`content/eval/labels.json`, taking the kinds in turn; the person gives each a
`human` score from 0 to 1 against its criteria, with a `note` where it isn't 1.
Then the judge scores the same replies, and the two are compared.

```bash
npm run eval:calibrate -- --collect 20   # 20 replies to score by hand
npm run eval:calibrate                   # the judge scores them too
```

It prints a row per reply, the ones where the two are more than 0.25 apart (with
the judge's reason), then `Agreement k of n` and the judge's average offset: above
0 it is kinder than the person, below it is harsher. It refuses to write over a
labels file, and to compare while a reply has no `human` score.

#### Growing an eval

`npm run eval:generate` writes candidate cases to `content/eval/candidates/<task>.json`,
which git ignores. None is kept until a person reviews it and copies it into its eval
file with its `source`:

```bash
npm run eval:generate -- --task chat --count 10      # a case per customer document (synthetic)
npm run eval:generate -- --task triage --count 18    # real requests and their labels (trace)
npm run eval:generate -- --task extract --count 12   # invented documents and their records (synthetic)
```

Keep a criterion only if the question asks for that fact, a forbidden phrase only if
no correct reply could say it, and a triage label only if the team table in
`brain/customers/fieldstone-supply.md` agrees. An extraction candidate's page is in
`content/eval/candidates/documents/`: copy it to `content/eval/documents/` with it.

#### The merge gate

`npm run eval` scores any of the 3 evals: `--task chat` (the default), `triage`,
`extract` or `all`. `--smoke` keeps only the cases marked `smoke` (11 chat, 4 triage,
4 documents), the subset a pull request runs.

```bash
npm run eval -- --task all --smoke --gate                     # what a pull request runs
npm run eval -- --task all --record                           # the full suite, kept in the scoreboard
npm run eval -- --task all --smoke --gate --report eval.md    # the comment's Markdown, to a file
```

- Each task ends with its mean ± the 95% margin and the noise: the smallest change
  that isn't chance at this many cases.
- `--gate` fails (exit code 1) on a hard failure (a forbidden phrase, an empty reply, a
  `mustCall` tool never called) or a mean under 0.70. A mean below the last recorded run
  of the same task and subset by more than the noise is a warning, not a failure.
- `--record` appends the commit, the mean and the margin of each task to
  `content/eval/scoreboard.jsonl`, one JSON line a run (`src/lib/scoreboard.ts`).
- `--report <file>` writes the table, the reasons and a last line of `**PASS**` or
  `**FAIL**`: the pull request's comment.

In CI, `.github/workflows/eval.yml` runs the check `smoke` on every pull request, and
`main` requires it (with `check`): a pull request whose gate fails can't be merged. When
the pull request touches a prompt, a tool, a model, `content/knowledge/` or
`content/eval/`, it runs the gate and keeps one comment up to date; any other pull
request passes it in seconds, with no model call. At 04:00 UTC it runs the full suite
with `--record` and proposes the new scoreboard lines as one pull request, from the
branch `eval-nightly` (`main` takes no direct pushes). While that pull request is open,
each night adds its lines to it, so an unmerged night is never lost; the branch is
rebuilt from `main` each time, and the title names the nights it holds. It needs `ANTHROPIC_API_KEY` as a
GitHub Actions secret, and runs on an in-memory database, so a pull request is scored on
the prompt in its own code.

### Reading a recording

A vision model reads still images, not video, so `npm run video` cuts a
recording into frames with ffmpeg (1 every 2 seconds, or `--every 1`),
has the small model describe them 8 at a time, and turns the descriptions
into a timeline. `--ask` answers a question from those notes, with the time.
Needs ffmpeg: `brew install ffmpeg`.

```text
$ npm run video walk.mp4 -- --ask "What did the second scene say?"
6 frames from 0:12 (1 every 2 s)

0:00-0:04: Blue title card reads "ALPHA" with "Scene 1" beneath it.
0:04-0:08: Green title card reads "BRAVO" with "Scene 2" beneath it.
0:08-0:12: Red title card reads "CHARLIE" with "Scene 3" beneath it.

Q: What did the second scene say?
A: At 0:04, the second scene's title card appeared: a green background reading "BRAVO" in large white letters, with "Scene 2" beneath it.

6553 in / 586 out, $0.0009
```

- **Frames**: `extractFrames` runs ffmpeg's `fps` filter, scaled to at most
  1024 px wide, and reads the PNGs from standard output (`image2pipe`), so
  nothing touches the disk. A frame at each scene change
  (`select='gt(scene,0.3)'`) is the other way to pick them.
- **Descriptions**: each image follows a text part with its time, so the
  model can tell the frames apart and say what changed.
- **The timeline** merges consecutive frames that show the same thing.
- `npm run test:live -- src/lib/__tests__/video.live.test.ts` has Chrome draw
  3 labeled scenes, joins them with ffmpeg, and checks the model reads each
  label, starts the timeline at 0:00 and says which scene said what.

**On the request page.** Each request's page has a Recordings section.
**Attach a recording** opens the file picker; choosing a video (up to 50 MB)
sends it at once, and the button reads "Reading the recording…" until the
timeline appears (about 5 seconds for 12 s of video on Haiku). The frame
notes and the timeline are saved on the request (the `recordings` table,
`src/lib/recordings.ts`), not the video: it lives in a temporary folder
while ffmpeg reads it, and a `finally` removes it. Each recording shows its
length in m:ss, when it was read, its frame count and the timeline, with a
question box that answers from the saved notes, with a time. The page has
no login, so each request takes at most 3 recordings and 20 questions an
hour, and the form says when a cap refuses. `next.config.ts` raises the
Server Action body limit and the proxy's to 50 MB (the proxy keeps only the
first 10 MB by default). Reading needs ffmpeg on the server: it runs in dev,
not on Vercel's functions yet.

Video generation (Runway, Luma, Kling) was an overview topic only: nothing
in WorkBot generates video.

### Integrations

WorkBot reaches the customer's own systems by the route each one needs
(`docs/integrations.md`): today the ticketing system, GitHub issues, through
GitHub's own MCP server. `npm run github:probe` checks the connection before
any product code: it lists the server's tools, reads a page of `GITHUB_REPO`'s
issues and tries a bad token, with each step's time. It needs `GITHUB_TOKEN` and
`GITHUB_REPO` (owner/name) in `.env.local`.

`/admin/tickets` shows the copy of that repository's issues in Postgres: the
repository, how many tickets, when they were last pulled and how many changed,
4 cards (the copy's size, the median lag by webhook and by pull, what
reconciliation fixed in the last day, and the page cache's hit rate), and a
table of them (number, title, state, assignee, labels, updated, a link to the
issue). "Sync now" pulls again and "Reconcile now" reads every issue and fixes
what the pulls missed, together up to 12 times an hour. Without
`GITHUB_TOKEN` and `GITHUB_REPO` it says how to set them.

The copy stays fresh 3 ways (`docs/data-layer.md`): the 15-minute pull,
`POST /api/github-webhook` for GitHub's signed `issues` deliveries (set
`GITHUB_WEBHOOK_SECRET` here and in the repository's webhook), and a
reconciliation at 03:00 UTC. Every issue and request becomes one `Ticket`, and
every assignee and document sender one `Contact`, which `find_contact` searches
(a phone typed any way). The rules in `content/rules.rules` and the customer's
`.rules` file run first: a ticket's
team from its words, a phone in E.164, a company from an email's domain, and an
invoice over $5,000 held for the finance lead (D22). How to bring up a customer,
add a rule or generate a kind of record from a description is in
[`docs/config.md`](docs/config.md) (D23).

An Inngest function pulls the same copy every 15 minutes, one run at a time. In
the terminal chat, `find_ticket` searches the copy, and `file_ticket` and
`comment_on_ticket` write through GitHub's server once per key: the same key
returns the first result, the body's last line is `Filed by WorkBot (<key>).`,
and `dry_run` shows the write without making it. Nothing closes, reassigns or
deletes a ticket. `docs/integrations.md` compares this route with Composio and
Nango, each entry marked measured, from the docs, or unknown (D21).

### Scraper

`npm run scrape <url>` reads a public page and prints the records on it that
fit a schema, as JSON (`src/lib/scrape.ts`). A selector says _where_ a value
sits in the HTML, so it breaks when the layout changes; a schema says _what_
we want, so the model finds it wherever the page put it. The page goes
through `fetchPage` (the `read_url` guards), becomes text, and Haiku returns
the records through `Output.object`, checked by Zod. `-- --pages 3` follows
the page's next link (`rel="next"`, or a link reading next, more, older, ›
or ») up to 3 pages; `--limit` caps the records.

The command's schema is `Supplier`: `name`, `hours`, `services`, `prices` and
`contact`, each in the page's own words, or `null` when the page doesn't say.

```text
$ npm run scrape https://www.papermart.com/pages/contact
[
  {
    "name": "PaperMart",
    "hours": "Mon-Fri, 7am-4:30pm PST.",
    "services": null,
    "prices": null,
    "contact": "Call Us 800.745.8800; Email info@papermart.com; Address 500 S Dupont Avenue Ontario, CA 91761 (No Walk-in Retail / Showroom)"
  }
]
1 record from 1 page, $0.0006
```

Check a site's `robots.txt` before scraping it, and honor its
`Crawl-delay` with `--delay <seconds>` (Hacker News asks for 30).

Tried on 3 kinds of page, on Haiku:

| Page                               | Kind                                                     | Result                                                                    |
| ---------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------- |
| PaperMart, contact page            | One supplier                                             | 1 record: hours and contact as written; services, prices `null` ($0.0006) |
| Wikipedia, largest container lines | A listing                                                | 30 records, one per company; hours, services, prices, contact `null`      |
| Printful, home page                | Drawn with JavaScript (1.5 KB of text in 407 KB of HTML) | 1 record: name, one service, address; hours and prices `null` ($0.0004)   |
| Hacker News, 2 pages (live test)   | A listing with a next link                               | 60 stories, 30 a page, after the 30-second wait ($0.0016)                 |

The scraper reads the HTML the server sends; it runs no JavaScript, so what
a script draws later is not there to read, and comes back `null`.

### A browser kept in bounds

`chromeBrowser(start)` (`src/lib/browser-agent.ts`) opens the Chrome
installed on this machine through Playwright (`playwright-core`, no browser
download): headless, 1024 × 768, service workers blocked, dialogs dismissed,
downloads refused, one tab. An agent drives it through 9 methods: `goto`,
`screenshot`, `click`, `type`, `press`, `scroll`, `wait`, `url`, `close`.

A web page is untrusted input: it can link, redirect or script its way to
`http://127.0.0.1`, the router or the cloud metadata service. So every request
goes through `bounds(start)`: the start site (for a file, that one file), any
public address (`checkUrl`, as `read_url` uses), and `about:`, `data:` and
`blob:`. Everything else is aborted. Chrome never connects on its own: each
http(s) request is sent from the route through `web.ts`'s `guardedFetch`,
which judges the address it connects to (a name can't turn private after the
check), and the start site goes to the addresses it had at launch. A
redirect's target is checked before Chrome follows it. The live test
(`browser-agent.live.test.ts`) runs a server on 127.0.0.1 and proves no
request reaches it: not from an `<img>`, a `fetch()`, a WebSocket (all are
closed), a `goto`, a redirect or a name that turns into 127.0.0.1.

### Browser agent

`npm run browse -- --start <url> "<task>"` works a site the way a person
would: it looks at a screenshot, picks one action, and the bounded browser
above runs it, until the task is done (`src/lib/browse.ts`). It is how a model
reaches a system with no API, such as a vendor's old invoice portal, and the
same loop computer use runs on a whole desktop.

Each step sends the task, the address, the actions so far and a 1024 × 768
PNG; the model answers one `Action` through `Output.object`: `click` (x, y),
`type`, `press` (Enter, Escape, Tab), `scroll`, `wait`, `goto`, `done` with the
result, or `give_up` with the reason, each with a `why`. A failed action (a
page outside the bounds, one that won't load) goes back to the model as an
error. A run stops after 15 steps (`--max-steps`). `--show` opens a visible
window.

```text
$ npm run browse -- --start file://$PWD/src/lib/fixtures/legacy-portal.html \
    "Find the payment status of invoice INV-4411 and report it word for word."
 1. click 279,136     The invoice number field is empty and visible; I need to click it before typing INV-4411.
 2. type "INV-4411"   The invoice number field is focused and empty; I need to enter INV-4411 …
 3. click 427,136     Invoice field now holds INV-4411; clicking Look up should display the payment status.
 4. wait 2000ms       The page shows 'Searching...' after clicking Look up; waiting for the result.
 5. done              The result table shows INV-4411 with payment status 'Paid on 2026-09-10 …'.

Done: Paid on 2026-09-10 by ACH, reference FS-88213
5 steps · 16051 in / 321 out · $0.0018
```

Keep the `--` after `browse`: without it, npm takes `--start` for itself.

### Web chat

`/chat` is WorkBot in the browser. `Chat` (`src/components/chat.tsx`) runs on
the AI SDK's `useChat`: each reply streams in as Markdown, with code
highlighted and a Copy button; each tool call shows as a panel that says what
it is doing ("Calculating…", "Reading page…") and opens to show its input and
output, or its error. A pulsing dot shows until the first word, and Stop ends
a reply. The list follows the stream while you are at the bottom and stops
when you scroll up. Enter sends; Shift+Enter adds a line. The rules (labels,
keys, scrolling) are in `src/lib/chat-ui.ts`, tested apart from React.

Conversations stay in the browser's `localStorage` (`src/lib/conversations.ts`),
read with `useSyncExternalStore`. A sidebar lists them newest first, titled by
the first question (on a phone, a select and a ＋ button): switch to one, start
a New chat, or delete one. A new chat's id comes from `crypto.randomUUID()`
after `io()`, inside `<Suspense>`, so the prerendered `/chat` holds only a
placeholder, never an id shared by every visitor.

### Web chat API

`POST /api/chat` streams WorkBot's reply on Vercel's
[AI SDK](https://ai-sdk.dev), in the UI message stream format its `useChat`
hook reads. `src/lib/web-chat.ts` maps the Day 7 tool registry into the SDK's
tools (one set for the terminal and the web), runs `streamText` with the
system prompt and up to 8 steps, and answers with
`createUIMessageStreamResponse`. The body is `{ id, messages }`; the messages
are checked with `safeValidateUIMessages` against the tools, and a bad body
gets a 400.

The model is the `chat` task's first route in `src/lib/routing.ts` (`anthropic/small`, `claude-haiku-5-5`), or the
one `ROUTES` puts first (`ROUTES=chat=anthropic/large`). Claude signs in with `ANTHROPIC_API_KEY`, or, with no key or
`ANTHROPIC_AUTH=login`, with the `ant auth login` token (on your machine).

The route is public, so what it can spend is capped (`config.chat`):

- 20 requests per 5 minutes per visitor (the `visitor` cookie) and 60 per IP,
  shared by every AI route; all 20 may come at once, then one more every 15
  seconds. Past that it answers 429 with `Retry-After`. Every request counts, valid
  or not, so cheap invalid ones can't flood the route. The counts live in memory,
  one set per server instance, so they cap bursts, not a total.
- Each reply has at most 2,000 output tokens, and the history it reads is
  fitted to 6,000 tokens (see "Long conversations" below).
- A body over 200 KB gets a 413 (the route stops reading at the cap), and a new question over 4,000 characters a
  400, so one request can't send the model an endless text.
- Each reply logs one `chat cost` line: conversation id, model, tokens and
  dollars (from the prices in `src/lib/providers.ts`), never the text.
- The web chat gets `customerTools()`: no `save_note` (it writes to the
  database), no web search, and the knowledge base's `faq` and `policies`
  only. The terminal gets `employeeTools()`.

```bash
curl -N http://localhost:3000/api/chat -H 'content-type: application/json' \
  -d '{"id":"c1","messages":[{"id":"m1","role":"user","parts":[{"type":"text","text":"What is 1234 * 5678?"}]}]}'
```

```text
data: {"type":"start"}
data: {"type":"tool-input-available","toolName":"calculator","input":{"expression":"1234 * 5678"},…}
data: {"type":"tool-output-available","output":"1234 * 5678 = 7006652",…}
data: {"type":"text-delta","delta":"1234 × 5678 = **7,006,652**",…}
data: {"type":"finish",…}
data: [DONE]
```

### Memory

The web chat remembers each visitor across conversations, keyed on the
anonymous `visitor` cookie (`visitorId()` in `src/lib/visitor.ts`).

1. **Before a reply**, `/api/chat` reads the visitor's newest 30 memories and
   adds them to the instructions as a note (`memoryNote`), framed as facts
   about the person, never as instructions.
2. **After the reply**, inside Next's `after()` so nobody waits for it, the
   `extract` task's model (`modelFor("extract")`, the small one)
   reads the exchange with `generateText` and `Output.object` and returns at
   most 3 lasting facts, each one sentence about "the person":
   - `preference`: how they want answers ("The person wants short answers.");
   - `entity`: their team, systems, vendors and people;
   - `case`: the requests and problems they work on.
3. New facts go to the `memories` table; the same sentence twice is one
   memory (`unique (visitor, text)`, `on conflict do nothing`).

A request without the cookie (curl, a script) reads and stores nothing. A
failed extraction, or a database that fails or takes over 1.5 s, costs the memory, never the
reply. Each extraction logs a `chat cost` line with conversation id `memory`
(about $0.0001 on Haiku). Because the note changes the instructions between
turns, the chat drops past reasoning from the history (`withoutPastReasoning`):
Claude signs each thinking block against the system prompt, and an old block
under a new prompt gets a 400. `src/lib/memory.ts` holds the table functions,
the note and the extractor.

`/settings` shows the visitor what WorkBot remembers, one card per kind, with
a Forget button per fact and a Forget all. The buttons are forms bound to
Server Functions (`src/app/settings/actions.ts`) that read the visitor from
the cookie, never from the form, so nobody can forget someone else's facts.

### Long conversations

Every reply sends the whole history, and it only grows. Before each reply,
`compact()` in `src/lib/context.ts` fits it to a budget
(`config.chat.contextTokens`, 6,000 tokens):

- `sizeOf(message)` estimates tokens at about 4 characters each, counting
  every part: text, and each tool's input and result, so a page read
  (up to 8,000 characters) counts for what it really sends.
- `fitContext(messages, budget)` keeps the first message (what the person
  came for) and the newest, then as many before it as fit. An oversized
  first or newest message is cut (to a quarter and a half of the budget),
  so the whole always fits. A history within budget comes back untouched.
- `summarize(model, dropped)` asks the small model for under 150 words on
  what was dropped, and the route adds it to the instructions as "Earlier in
  this conversation: …". The same dropped messages come back every turn, so
  each summary is cached (per server instance, by model and content); a
  stopped reply caches none. A tool call too big to keep becomes a clipped
  line of text, never a half-cut call.

A summary that fails or takes over 10 s costs the summary, never the reply.
Each one logs a `chat cost` line with conversation id `summary` (under
$0.0001 on Haiku). The summary and the memory note are read side by side,
so the reply waits for the slower one, not both.

### Dashboards

`/dashboards` turns a description into a page. Pick one of the three examples
(an operations dashboard, an intake form, a timeline of requests) or write
your own; the page draws itself while `/api/generate` streams it.
`useUIStream` applies the JSON patches to a spec, and
`src/components/generated-ui.tsx` renders it: one React component per catalog
entry (shadcn primitives, charts in SVG and CSS), with the page's state in a
store it owns, so bound fields and tabs keep their values.

Once a page is on screen, the next description edits it ("add a pie chart of
requests by priority"): the page goes back with the request
(`send(prompt, { previousSpec })`), so the model sends only the patches that
change it. An example or **New page** starts over. A generated form's button
runs the `submit_request` action (`src/lib/submit-request.ts`): it checks the
values with the request schema, files them through `POST /api/requests`, and
writes `{ ok, message }` to `/form/result` for the page to show; the request
then appears on `/requests`.

### Generated pages API

`POST /api/generate` builds a page from a description with
[json-render](https://json-render.dev). The body is `{ prompt, currentSpec? }`;
`currentSpec` is the page on screen (`{ root, elements, state }`), sent to edit
it instead of starting over. `src/lib/generate.ts` puts three things in one
model call: the catalog's prompt (`src/lib/catalog.ts`) with WorkBot's rules
(use the numbers as they are, never invent figures), the live numbers from
`requestSummary()` as JSON, and, for an edit, the current page. It answers a
plain text stream of JSON patches, one per line, the first setting `/root`:

```bash
curl -N -X POST http://localhost:3000/api/generate \
  -H 'content-type: application/json' \
  -d '{"prompt":"Open requests by team, and the latest requests"}'
```

It shares the web chat's per-visitor limit (429), caps the body at 200 KB
(413), the description at 2,000 characters and the reply at 8,000 output
tokens (`config.generate`), and logs each page's cost.

### Analytics

WorkBot measures the intake funnel in [PostHog](https://posthog.com):

```text
request_form_viewed → request_submitted → request_viewed → request_status_changed
```

`src/proxy.ts` gives each visitor an anonymous id in the `visitor` cookie,
which only `visitorId()` in `src/lib/visitor.ts` reads, and
`track()` in `src/lib/analytics.tsx` posts each step to PostHog after the page
is sent, so analytics never slows a page down. Events name the record they are
about (`requestId`, `team`, `status`, and `from` for the status before a
change) and never anything a person typed. A visit counts once:
`request_viewed` skips the page's re-render after a status change, and moving
a request to the status it already has records nothing.
To turn it on, set `POSTHOG_KEY` (your project key, `phc_...`) in `.env.local`;
events go to PostHog's US cloud. Without a key, nothing is sent.

### Signing in

`/sign-in` turns a key into a 7-day session (the `workbot_session` cookie).
Two layers split the work. `src/proxy.ts` sends a request for `/admin`,
`/requests`, `/dashboards` or `/voice` with no session cookie and no bearer to
`/sign-in?next=...`; it never checks that either one is good.
`requireUser(role)` in `src/lib/auth.ts` is the real check, made where a page or
action reads its data: no valid session goes to `/sign-in`, a role that is too
low gets the forbidden page. The existing pages, actions and routes don't call
it yet, so any cookie value still opens them.

`npm test` runs every query on a fresh in-memory Postgres (`memory://`), so
tests need no server. The table is created on the first connection, from
`src/lib/schema.ts`.

### Commands

| Command               | What it does                                                                                                                 |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`         | Start the dev server with live reload                                                                                        |
| `npm run inngest`     | Start Inngest's dev server (the workflow engine) against the app; runs at http://localhost:8288                              |
| `npm run build`       | Make a production build                                                                                                      |
| `npm start`           | Serve the production build (run `build` first)                                                                               |
| `npm test`            | Run the unit tests once with Vitest                                                                                          |
| `npm run test:live`   | Run the live tests on the real API (see "Model providers"); costs under $0.01                                                |
| `npm run check`       | Generated files, lint, format, types, tests and build, app and site, as a cached task graph (Turborepo): run before a commit |
| `npm run dev -w site` | Start the public site on http://localhost:3001                                                                               |
| `npm run format`      | Fix formatting with Prettier                                                                                                 |
| `npm run loop`        | Run and time the pull request loop (see below)                                                                               |
| `npm run health`      | Check `/api/health` in one line; `-- --url <base>` for a deployment                                                          |
| `npm run chat`        | Talk to WorkBot in the terminal (see "Model providers")                                                                      |
| `npm run scrape`      | Print the supplier records on a public page as JSON (see "Scraper")                                                          |
| `npm run generate`    | Write each entity's files from `content/entities/`; `-- --check` fails on a difference                                       |
| `npm run rule`        | Ask the model for a rule in the rule language; `-- --approve` adds it to the customer's file                                 |
| `npm run browse`      | Drive Chrome toward a task from screenshots (see "Browser agent")                                                            |

Stop the dev server with **Ctrl + C**.

### The public site

`site/` is a second Next.js app, `workbot-site`: WorkBot's public page, with
the product in one sentence and its 3 capabilities. It is an
[npm workspace](https://docs.npmjs.com/cli/using-npm/workspaces), so one
`npm install` at the root installs both apps and there is one lockfile. It
runs on port 3001, beside the app on 3000, and needs no secret. The root
TypeScript and ESLint configs skip it; it has its own, and `npm run check`
runs the site's check last. [`site/AGENTS.md`](site/AGENTS.md) says what the
site is and what it is not.

### Claude Code skills

Skills in `.claude/skills/` give Claude Code a fixed recipe for common jobs.

| Skill                         | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/component <Name>`           | Creates `src/components/<kebab-name>.tsx` from shadcn/ui primitives, with a test in `__tests__/`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `/api-route <name> [methods]` | Creates `src/app/api/<name>/` with Zod schemas, one handler per method and tests                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `/pre-deploy`                 | Type check, tests, no `console.log` in `src/`, every `.env.example` variable set: a pass/fail table and a verdict                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `/pr-review [number]`         | Runs the 4 review agents on a PR (or this branch) and writes one review: the brief's criteria, then findings by severity, then `Verdict: approve` or `Verdict: request changes`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `/linear-issue <task>`        | Turns a task into Linear tickets, one per deliverable, split into sub-issues of up to 2 hours only when one PR can't do it, all due the day they start; asks before creating them                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `/pr-loop <WB-n> \| merge`    | Takes a ticket from `main` to an approved PR in 6 stages: lock the outcome with the owner (a five-line plan), build and compress (a draft PR), review rounds (Codex and the 3 agents, at most 3), verify (security, live use, check, CI), ready the PR with a Progress checklist and explain in plain words what was built (with a simple flow), then stop for approval. `merge` merges, cleans the branches and marks it Done                                                                                                                                                                                                                                                                                                                                                                                    |
| `/brief <gap or area>`        | Writes agent-sized task briefs into `docs/fleet-tasks.md` (goal, checkable criteria, constraints, the files it changes and reads, the test to write first); `node scripts/fleet.mjs file docs/fleet-tasks.md` files each as a GitHub issue labeled `fleet`; `dispatch --local 6 --cloud 12` starts an agent per issue (a worktree with headless `claude -p`, or `claude --cloud`) `status` prints the board, `merge --batch 6` reviews, merges and checks `main` with `npm run check` and the eval gate `npm run eval -- --task all --smoke --gate` (reverting what breaks it), and `run` repeats them until done, then `report` (`report --json` also writes `content/eval/fleet.json`); a PR the queue leaves to a person gets `needs-person`, and `requeue F07` runs a task again after its brief is rewritten |
| `/linear-fleet [WB-n ...]`    | Writes a brief per unblocked sub-issue in `docs/fleet-tasks.md`, does the setup a fleet task may not, files each brief as a GitHub issue linked on its sub-issue, runs the fleet, and closes each sub-issue, then the ticket, as their issues merge                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `/likeim5 [area]`             | Explains WorkBot to an engineer in a Claude Doc: the system design, the folders whose reason isn't obvious, the trade-offs (measured where there is a number), the differences from the course and the weak spots; one area (`design`, `folders`, `trade-offs`, `course`, or a topic) or all of it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `/workflow-map [flow]`        | Explains one code flow in Portuguese, the same in the terminal and in a Markdown map in `docs/workflow-map/<folder>/`: the order things happen in, what each file or message holds (the minimal real example and a field table), who reads it and when, when each path is used, and before/after for a change; a Mermaid drawing only when the flow branches                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

### Claude Code review agents

Subagents in `.claude/agents/` each review code from one angle and leave the
others to the rest. They answer with findings only, most severe first, each
with a file, a line and a one-line fix.

| Agent                  | Looks for                                                                               |
| ---------------------- | --------------------------------------------------------------------------------------- |
| `bug-hunter`           | Wrong results, crashes, edge cases, missed `await`, stale cache                         |
| `performance-reviewer` | Needless dynamic routes, client JavaScript, serial requests                             |
| `security-reviewer`    | Leaked secrets, unvalidated input, injection, unsafe redirects                          |
| `brief-reviewer`       | Each criterion of the issue the PR closes: met and tested, met but untested, or not met |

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

A 4th server, **database**, runs on your machine: Claude Code starts
`mcp/database.ts` and talks to it over stdio. It lets Claude read WorkBot's
Postgres and never change it.

| Tool / resource  | What it answers                                 |
| ---------------- | ----------------------------------------------- |
| `query`          | one SELECT, up to 100 rows                      |
| `schema`         | every table, with its columns and constraints   |
| `describe-table` | one table: columns, row count and 5 sample rows |
| `db://tables`    | the table names (a resource, for `@` mentions)  |

- It needs a Postgres server: `DATABASE_URL=postgres://...` in `.env.local`.
  The embedded database (`.data/pg`) can be open in one process only, so the
  server refuses it.
- Reads only, twice over: each statement runs as a subquery (no writes, one
  statement, at most 100 rows) inside a `READ ONLY` transaction that is
  always rolled back.
- Check it with `/mcp` (database → connected), then ask "how many requests
  does each team have?".

A 5th server, **posthog**, also runs on your machine (`mcp/posthog.ts`). It
reads WorkBot's analytics events from PostHog's API, so Claude can check which
events fired and with which properties.

| Tool                    | What it answers                                                          |
| ----------------------- | ------------------------------------------------------------------------ |
| `get-events`            | recent events, newest first; filter by name, visitor and minutes back    |
| `get-event-definitions` | every custom event name PostHog has received, with when it was last seen |
| `check-event-fired`     | one sentence: was this event captured in the last N minutes, and when    |

- It needs `POSTHOG_PROJECT_ID` (the number in `us.posthog.com/project/<id>`)
  and `POSTHOG_PERSONAL_KEY` (Settings → Personal API keys, `phx_...`, with
  read access to events) in `.env.local`. The key never leaves that file.
- It only reads, and strips PostHog's own `$` properties from every answer.
- Check it with `/mcp` (posthog → connected), walk the funnel, then ask
  "which events fired in the last 15 minutes?".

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
How much faster this made each PR, step by step, is in
[Day 2's notes](docs/days/day-2.md#quão-rápido-é-o-ciclo).

### Parallel sessions in worktrees

To work on several tickets at once, give each ticket its own
[git worktree](https://git-scm.com/docs/git-worktree): a second folder with
its own branch and `node_modules`, so Claude Code sessions don't step on each
other. Open one terminal split per worktree and run one session in each.

```bash
git worktree add ../workbot-wb-5 -b feature-request-detail-page main
cd ../workbot-wb-5 && npm install     # every worktree installs its own
# brief the session: ticket id, its criteria, its branch
git worktree remove ../workbot-wb-5   # after its PR merges
git worktree prune                    # forget folders deleted by hand
```

- A branch can be checked out in only one worktree at a time.
- All worktrees share one git stash: set work aside with a commit, not
  `git stash pop`.
- Merge one PR at a time and move the next branch onto the new `main` first.
- Parallel is as fast as its slowest session: Day 4 measured
  [12:58 per feature in parallel against 6:36 alone](docs/days/day-4.md#números).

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

| Route                 | Type | What it is                                                                                                                                   |
| --------------------- | ---- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                   | Page | Landing page: what WorkBot is, with links to settings and health                                                                             |
| `/sign-in`            | Page | Sign in with a key: a 7-day session, then back to `next`                                                                                     |
| `/api/health`         | API  | Health check: app and database up (200), or database unreachable (503)                                                                       |
| `/health`             | Page | System health: the same check as a page, green or red, with the terminal commands                                                            |
| `/api/requests`       | API  | `GET` lists work requests; `POST` files one (201, or 400 with the issues)                                                                    |
| `/chat`               | Page | Web chat: WorkBot streams its replies as Markdown and shows each tool call                                                                   |
| `/voice`              | Page | Voice line: describe a problem out loud; WorkBot asks up to 2 questions and files a request                                                  |
| `/dashboards`         | Page | Generated pages: describe a dashboard, form or timeline; WorkBot builds it from the catalog as it streams                                    |
| `/api/chat`           | API  | `POST` streams WorkBot's reply (AI SDK UI message stream), with tool calls                                                                   |
| `/api/generate`       | API  | `POST` streams a page built from the catalog and the live requests (json-render JSON patches)                                                |
| `/api/intake`         | API  | `POST { message }` triages a message (small model) and files it as a request: 201, 400, 413, 429 or 502                                      |
| `/api/voice`          | API  | `POST { turns }` gives WorkBot's next line (small model); when done, files the request: 200, 400, 413, 429 or 502                            |
| `/api/documents`      | API  | `POST { text }`, `{ url }` or form-data `document`: classifies, extracts and files the request (small model): 201, 400, 413, 429, 502 or 504 |
| `/api/github-webhook` | API  | `POST` takes GitHub's signed `issues` deliveries into the ticket copy: 200, 204 (ignored), 400 or 401                                        |
| `/api/vendors`        | API  | `GET` lists vendors; `POST` adds one: 201, or 400 with the issues (generated)                                                                |
| `/api/locations`      | API  | `GET` lists locations; `POST` adds one: 201, or 400 with the issues (generated)                                                              |
| `/api/inngest`        | API  | Inngest's serve route: `GET`/`PUT` tell the engine the app's durable functions, `POST` runs a step; signed in production                     |
| `/admin`              | Page | Admin console: side navigation, and the overview of requests                                                                                 |
| `/requests`           | Page | Requests: every work request in a table, newest first                                                                                        |
| `/requests/new`       | Page | Intake form: file a request; a Server Action checks it and shows errors                                                                      |
| `/requests/<id>`      | Page | One request in full, with status buttons and the research agent's latest report (Investigate); 404 if unknown                                |
| `/requests/<id>/edit` | Page | Edit a request: the form, filled in with its title, details, team and priority                                                               |
| `/policies`           | Page | Policies: every company policy, from `content/knowledge/policies/`                                                                           |
| `/policies/<slug>`    | Page | One policy rendered from Markdown, prerendered at build time; unknown slugs 404                                                              |
| `/admin/inbox`        | Page | Document inbox: upload a batch, follow each document, approve or reject the doubtful ones, and read the outbox                               |
| `/admin/traces`       | Page | Traces: what every model call of the last 24 hours cost, how long it took, whom it served and what failed                                    |
| `/admin/evals`        | Page | Evals: each task's last run, baseline and trend, every run against the 0.70 floor, today's failed calls, the frameworks and the fleet        |
| `/admin/prompts`      | Page | Prompts: the versions of the system prompt, each one's share of the traffic, and a form to add one                                           |
| `/admin/tickets`      | Page | Tickets: the copy of the repository's issues, its lag by path, reconciliation and the page cache, Sync now and Reconcile now                 |
| `/admin/vendors`      | Page | Vendors, generated from `content/entities/vendor.json`: the rows and a form to add one                                                       |
| `/admin/locations`    | Page | Locations, generated from `content/entities/location.json`: the rows and a form to add one                                                   |
| `/admin/settings`     | Page | Admin settings: this deployment and the Vercel deployments                                                                                   |
| `/settings`           | Page | What WorkBot remembers about you, grouped by kind, with Forget per fact and Forget all                                                       |
| `/robots.txt`         | File | Tells crawlers to index the pages and skip `/api/`                                                                                           |
| `/icon.svg`           | File | The app icon, shown in the browser tab                                                                                                       |

Check that the app and its database are up, from a browser at
[`/health`](http://localhost:3000/health), or from a terminal:

```bash
npm run health                     # ✓ app up · ✓ database ok · commit local · 200 in 18 ms
npm run health -- --url https://plank-fde-training-app.vercel.app
curl -s http://localhost:3000/api/health   # no repo needed
# {"status":"ok","commit":"local","database":"ok"}
```

`npm run health` exits with code 1 when the answer is not 200, so a script
or CI job can stop on it.

It runs `select 1` on the database. If that fails or takes over 5 seconds,
it answers **503** with `"status":"error"` and `"database":"unreachable"`, so
an uptime monitor sees the outage; the reason goes to the server logs only.
A page that fails to render shows the error page (`src/app/error.tsx`), with
a **Try again** button and an error reference to find in the logs; unknown
URLs still get the 404 page (`src/app/not-found.tsx`).

`commit` comes from `src/lib/config.ts`: the first 7 characters of the deployed
Git commit on Vercel (`VERCEL_GIT_COMMIT_SHA`), or `local` on your machine. The
same module reads `VERCEL_ENV` (`production`, `preview`, or locally `development`,
or `test` when `NODE_ENV=test`).

`/admin/settings` lists deployments in progress and recent ones from the Vercel API.
Set `VERCEL_TOKEN` and `VERCEL_PROJECT_ID` (plus `VERCEL_TEAM_ID` for a team
project) in `.env.local` to turn it on; without them the page says what to set.

New pages go in `src/app/<route>/page.tsx` and API endpoints in
`src/app/api/<name>/route.ts`. Add each main route to this table.

The knowledge base is 52 Markdown documents in `content/knowledge/`, in 5
sections: `policies` (also the `/policies` pages), `manuals`, `it`, `faq` and
`people`. Each starts with front matter: `title`, `summary`, `owner` and
`updated` (a date such as `2026-01-31`), and splits into `##` sections whose
headings make sense on their own, since search returns one section at a time.
`src/lib/knowledge.ts` reads and checks them, so a missing field fails
`npm test` and the build. `content/knowledge/AGENTS.md` has the rules.

Search runs on the `chunks` table, one row per `##` section with its
document's title, built by `npm run knowledge:index` (or by the first search
that finds it empty):

```text
$ npm run knowledge:index
Indexed 52 documents into 206 chunks, with voyage-3.5 embeddings, in 3.2s.
```

By meaning, "my parcel got smashed in transit" finds the damaged-shipment
sections, which share none of its words; by words it finds lost parcels.

- **`find`** ranks chunks by meaning (cosine distance between Voyage AI
  `voyage-3.5` embeddings, stored with pgvector) when `VOYAGE_API_KEY` built
  the index, and by words otherwise (a Postgres `tsquery`: any of the
  question's words, more matches first).
- **`grep`** runs a regular expression over the raw text, for an exact phrase
  or figure.

Postgres needs the pgvector extension: `brew install pgvector` locally;
PGlite loads it on its own. A Voyage account without a payment method gets 3
requests and 10,000 tokens a minute: the embedder sends batches of about 6,000
tokens and, on a 429, waits and asks again (a search's question once, then
searches by words).

## 🚢 Deploy

WorkBot runs on Vercel, its workflows on Inngest Cloud and its data on Postgres.
Give each environment its own database and its own keys, so a test never touches
real data and a leaked key opens one place only.

| Environment     | Runs on                                  | Database                       | Inngest                            |
| --------------- | ---------------------------------------- | ------------------------------ | ---------------------------------- |
| **Development** | Your machine, `npm run dev`              | Local Postgres, or PGlite      | `npm run inngest`, no keys         |
| **Staging**     | A Vercel project of its own, from `main` | A Postgres database of its own | Its own environment, with its keys |
| **Production**  | The production Vercel project            | The production database        | The **Production** environment     |

Set up staging and production the same way, in this order:

1. **Postgres with pgvector.** In the Vercel project, **Storage**, create a Neon
   database (or use any Postgres that has the `vector` extension). Vercel sets
   `DATABASE_URL`. WorkBot creates the extension and its tables when it first
   connects. Without a database it keeps the data in memory, and a restart
   loses it.
2. **Inngest Cloud.** Install Inngest's Vercel integration for this project
   only. It sets `INNGEST_EVENT_KEY` and `INNGEST_SIGNING_KEY`, and registers
   `/api/inngest` after each deploy. Vercel protects the address of each single
   deploy, so give Inngest the project's own domain as its custom production
   domain. Opening `/api/inngest` in a browser answers 401: only signed calls
   get in.
3. **The other variables**, in **Settings**, **Environment Variables**
   (`.env.example` explains each one):

   | Variable              | What happens without it                             |
   | --------------------- | --------------------------------------------------- |
   | `ANTHROPIC_API_KEY`   | The chat and everything else that uses the AI fails |
   | `ADMIN_PASSWORD`      | Nobody can change a prompt (16 characters or more)  |
   | `ALERT_DAILY_DOLLARS` | The spend alert comes at $5 a day                   |
   | `VOYAGE_API_KEY`      | The knowledge base is searched by words only        |
   | `POSTHOG_KEY`         | No analytics                                        |

4. **Check before the deploy:** `/pre-deploy` in Claude Code, or `npm run check`.
5. **Deploy.** Merging to `main` deploys. A changed variable needs a redeploy.
6. **Check after it:** `npm run health -- --url <address>` says 200,
   `/admin/traces` and `/admin/prompts` open, and Inngest Cloud lists
   `document-approval`, `reminders`, `retention`, `sync-tickets` and `watch`.

To undo a bad deploy, use **Instant Rollback** in Vercel. A bad prompt needs no
deploy: give the old version 100 on `/admin/prompts`.

**Today** only development and production exist. Vercel's previews share
production's database, so don't test writes on a preview until staging has its
own. Production has no `ANTHROPIC_API_KEY`, on purpose: its AI features are off, so
the watch runs there but has no calls to alert about.

## 🧱 Tech stack

How the parts fit together, with the tradeoffs and what is missing:
[`docs/architecture.md`](docs/architecture.md).

What stays true from task to task (the product, the decisions, the customer and the house style) is the
company brain, [`brain/`](brain/README.md): agents read its index first.

How we work with Claude Code, Codex and OpenCode, from issue to merged PR:
[`docs/agentic-development.md`](docs/agentic-development.md).

- **[Next.js 16](https://nextjs.org)** with the App Router and Cache Components
- **React 19** and **TypeScript** in strict mode
- **[Zod](https://zod.dev)** to validate API input and output
- **Postgres**, through [postgres.js](https://github.com/porsager/postgres),
  or embedded with [PGlite](https://pglite.dev) when there is no server
- **[Vitest](https://vitest.dev)** for unit tests
- **[Tailwind CSS v4](https://tailwindcss.com)** and **[shadcn/ui](https://ui.shadcn.com)** components
- **ESLint** and **Prettier**, checked in CI by **GitHub Actions**
- Deployed on **[Vercel](https://vercel.com)**

## 📁 Project structure

```text
content/
└── knowledge/            the knowledge base: 52 documents in 5 section folders
site/                     the public site: a second Next.js app (npm workspace)
src/
├── app/                  routes: each folder is a URL
│   ├── layout.tsx        shared layout for every page
│   ├── page.tsx          /
│   ├── admin/            /admin, /admin/inbox, /admin/traces, /admin/evals, /admin/prompts, /admin/settings
│   ├── settings/         /settings: what WorkBot remembers, and Forget
│   ├── requests/         /requests, /requests/new
│   ├── policies/         /policies, /policies/<slug>
│   └── api/              /api/health, /api/requests, /api/inngest
├── inngest/              the durable workflows: the client, the events, the approval workflow, the reminders, the watch
├── proxy.ts              runs before each page: the anonymous visitor cookie
├── components/
│   └── ui/               shadcn/ui components
└── lib/
    ├── analytics.tsx     track() and <Track>: funnel events sent to PostHog
    ├── eval.ts           scores a prompt version on the golden cases, with a model as the judge
    ├── prompts.ts        the system prompt's versions, and which one a visitor gets
    ├── tracing.ts        withTrace() and traced(): what each model call cost, and for whom
    ├── visitor.ts        visitorId(): who is asking, from the visitor cookie
    ├── memory.ts         what the chat remembers per visitor: table, note, extractor
    ├── context.ts        fits a long chat to the token budget, summarizing the middle
    ├── agent.ts          the agent loop: model, tools, results, again, within limits
    ├── investigate.ts    the research agent: one loop with the knowledge and web tools
    ├── knowledge-tools.ts find, ls, cat and grep over the knowledge base, by section
    ├── explainer.ts      the reply pipeline on the Claude Agent SDK: 3 agents, hooks, trace
    ├── config.ts         the app's settings, built from env
    ├── db.ts             the only file that talks to the database: query()
    ├── health.ts         the health check, shared by /api/health and /health
    ├── schema.ts         the tables, created on the first connection
    ├── request-model.ts  request schemas, constants and labels (no database)
    ├── requests.ts       the request queries: create, list, get, update
    ├── deployments.ts    reads deployments from the Vercel API
    ├── policies.ts       reads and checks the policy files
    └── env.ts            the only file that reads environment variables
```

`site/` is the first step towards the monorepo the course moves to from
Week 6, with room for several apps and shared packages.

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
  [`docs/backlog/`](docs/backlog/README.md), end the subject with its id, like
  `(WB-6)`. That links the commit to the ticket's acceptance criteria. Ticket
  ids go in commit subjects only, never in code.
- **Short:** at most 72 characters, in English, starting with a verb (Add,
  Show, Fix, Remove…), no period at the end.
- **Branch:** `feature-<name>-<detail>`, e.g. `feature-workflows-list-page`.

## 📅 Course journal

What each day built, what we measured and what we learned. Open a day for
the short version; [`docs/days/`](docs/days/) has the full notes.

<details>
<summary><b>Day 1</b> · The starting app · PRs #1–#4</summary>

- Built config, `/api/health`, the landing page and `/settings`, each typed
  by hand: 7:45 per PR on average.
- **Learned:** read the Next.js docs in `node_modules` first (this version is
  newer than the examples online); read `process.env` only in `env.ts`.

[Full notes →](docs/days/day-1.md)

</details>

<details>
<summary><b>Day 2</b> · A timed PR loop, tests and Claude Code tooling · PRs #5–#24</summary>

- Built `npm run loop` to run and time every step from branch to merge, then
  Vitest, four skills, three review agents and a Prettier hook.
- **The loop got 8× faster:** 7:45 per PR by hand, 0:58 with Claude Code and
  the script. The slowest step was waiting for CI and Vercel (0:17).
- **Learned:** the time goes to the steps around the code, so script them; a
  test must be able to fail; write a pattern down once as a skill; split
  reviews by angle.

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
<summary><b>Day 4</b> · Parallel sessions, worktrees and a second app · PRs #38–#47</summary>

Four tickets ran at once, one Claude Code session per git worktree, then the
public site ran alone to compare the two.

| Ticket | What                                                      | How        | PR  |
| ------ | --------------------------------------------------------- | ---------- | --- |
| WB-5   | `/requests/<id>`: one request in full, 404 if unknown     | worktree   | #38 |
| WB-6   | Buttons that move a request to another status             | worktree   | #41 |
| WB-7   | Team and status filters, kept in the address              | worktree   | #39 |
| WB-8   | 8 company policies as Markdown, at `/policies`            | worktree   | #40 |
| WB-9   | Folder `CLAUDE.md` files for API routes and policies      | sequential | #42 |
| WB-10  | The public site, `site/`, as a second app (npm workspace) | sequential | #46 |
| WB-11  | Parallel against sequential time, in the PRs and notes    | sequential | #47 |
| WB-24  | Worktrees and terminal splits, one session each           | setup      | #48 |

- **Parallel vs sequential:** 12:58 per feature in parallel (4 features in
  51:53) against 6:36 for one feature alone. The slowest step was one
  parallel session that stopped, then had to catch up with main.
- **Tests:** from 43 to 142, with property, contract, XSS and docs ↔ routes
  checks (#43). 11 bugs planted on purpose, 11 caught; 2 real bugs fixed.
- **Learned:** parallel is as fast as its slowest session; worktrees share
  one git stash; Codex review catches drift too (a dead "Live demo" link).

[Full notes →](docs/days/day-4.md)

</details>

<details>
<summary><b>Day 5</b> · Postgres, health checks, analytics and MCP servers · PRs #49–#56</summary>

| Ticket | What                                                        | PR       |
| ------ | ----------------------------------------------------------- | -------- |
| WB-12  | Requests stored in Postgres (local server or embedded)      | #49      |
| WB-13  | `/api/health` checks the database: 200 or 503; `error.tsx`  | #50      |
| WB-25  | A `/health` page and `npm run health` for the terminal      | #51      |
| WB-14  | A read-only database MCP server                             | #52      |
| WB-15  | The intake funnel in PostHog, anonymous and typed-text-free | #53      |
| WB-26  | Edit a request at `/requests/<id>/edit`                     | #54      |
| WB-16  | A PostHog MCP server, and the funnel gaps it found          | #55, #56 |

- **Numbers:** 7 loops, 7:49 on average (3 within 6:00); coding was the
  slowest step each time. Tests from 142 to 230.
- **The PostHog MCP server paid off:** on real data it showed an extra
  `request_viewed` on every status change (`refresh()` re-renders the
  page); fixed, and a second run confirmed it.
- **Learned:** `.env.local` beats `.env` even when empty; PostHog's `phc_`
  key sends and `phx_` reads; check secrets by prefix and length, never by
  printing them; analytics needs checking against real events.
- **Open:** production still has no hosted Postgres.

[Full notes →](docs/days/day-5.md)

</details>

<details>
<summary><b>Day 6</b> · Model providers, a system prompt and a terminal chat · PRs #58–#65</summary>

| Ticket | What                                                         | PR  |
| ------ | ------------------------------------------------------------ | --- |
| WB-27  | Anthropic and OpenAI behind one `Provider`, priced per model | #60 |
| WB-28  | WorkBot's system prompt: 4 parts, 169 words                  | #61 |
| WB-29  | `npm run chat` with `/model`, `/system` and `/cost`          | #64 |
| WB-30  | `npm run test:live` on the real API, kept out of `npm test`  | #65 |

- **Numbers:** 8 loops, 3:47 on average (7 within 6:00). Tests from 230 to
  261, plus 3 live. The first real reply cost $0.000005.
- **Also:** a `/linear-issue` skill (#58) drafted Day 6 and Day 7's issues.
- **Learned:** an API key needs a workspace, credits and a spend limit
  above zero; current Claude models refuse `temperature`; cleanup runs only
  after a PR reads `MERGED`.
- **Open:** OpenAI never called live (no key).

[Full notes →](docs/days/day-6.md)

</details>

<details>
<summary><b>Day 7</b> · Tools, a tool loop and a research chain · PRs #66–#69</summary>

| Ticket | What                                                        | PR  |
| ------ | ----------------------------------------------------------- | --- |
| WB-31  | A tool registry: `calculator` and `save_note`               | #66 |
| WB-32  | `read_url` and `web_search`, safe against private addresses | #67 |
| WB-33  | The tool loop on both providers; the chat shows each call   | #68 |
| WB-34  | `/research`: answers from the policies, with citations      | #69 |

- **Numbers:** 4 loops, 7:48 on average (1 within 6:00); review rounds
  were the cost. Tests from 261 to 385. `/research` costs about $0.006.
- **Codex raised 7 findings**, all addressed: DNS rebinding, reserved
  ranges, IPv6 spellings of private addresses, and the last tool round
  being dropped.
- **Learned:** allow IPv6 by list, don't deny by list; check the address
  you connect to, not only the URL; a small model plans, a large one writes.
- **Open:** no Brave key (policies only), no OpenAI key.

[Full notes →](docs/days/day-7.md)

</details>

<details>
<summary><b>Day 8</b> · The web chat on the AI SDK · PRs #72–#78</summary>

| Ticket | What                                                      | PR  |
| ------ | --------------------------------------------------------- | --- |
| WB-35  | `/api/chat` streams replies on the AI SDK, with the tools | #73 |
| WB-36  | `/chat`: Markdown, code blocks and tool calls             | #74 |
| WB-37  | Conversations in `localStorage`                           | #75 |
| WB-38  | `/admin/assistant` in the console                         | #76 |
| WB-40  | Spend limits: rate, tokens, history and size              | #77 |
| WB-39  | `maxDuration = 60` and the deploy checks                  | #78 |

- **Numbers:** 6 loops, 12:58 on average without the overnight wait (1
  within 6:00). Tests 435. Production health reports the database.
- **Codex raised 9 findings**: public spend (became WB-40), message size,
  a body read whole, a mobile gap; 2 false positives, 1 kept on purpose.
- **Learned:** budget a public route before it ships; count bytes while
  reading; keep random ids out of the prerendered page.
- **Open:** production needs `ANTHROPIC_API_KEY` on Vercel; rate limits
  are per instance.

[Full notes →](docs/days/day-8.md)

</details>

<details>
<summary><b>Day 9</b> · Generative UI with json-render · PRs #82–#87</summary>

| Ticket | What                                                        | PR  |
| ------ | ----------------------------------------------------------- | --- |
| WB-42  | The json-render catalog: 22 components and `submit_request` | #82 |
| WB-43  | `/api/generate` streams a page on the live request numbers  | #83 |
| WB-44  | `/dashboards` draws the page while its JSON streams         | #84 |
| WB-45  | Follow-ups edit the page; generated forms file requests     | #85 |

- **Numbers:** 4 loops, 8:21 on average (1 within 6:00). Tests 478, plus
  a live test at $0.0018 a page.
- **Codex raised 3 findings**: a missing result path and typed values
  overwritten while streaming, both fixed; 1 false positive.
- **Learned:** the live test caught optional props the mocks missed; read
  the library's client before fixing the server contract; merge streamed
  state, don't copy it.
- **Default model:** Claude Haiku (#87), about a fortieth of Opus per token.
- **Open:** production needs the key and a hosted database; no Stop
  button while a page streams.

[Full notes, with diagrams and how each piece works →](docs/days/day-9.md)

</details>

<details>
<summary><b>Day 10</b> · Memory and context · PRs #90–#93</summary>

| Ticket | What                                                               | PR  |
| ------ | ------------------------------------------------------------------ | --- |
| WB-46  | `visitorId()`: the only reader of the anonymous visitor cookie     | #90 |
| WB-47  | The chat remembers facts about each visitor across conversations   | #91 |
| WB-48  | `/settings` lists the memories by kind, with Forget and Forget all | #92 |
| WB-49  | Long chats fit a 6,000-token budget; the middle becomes a summary  | #93 |

- **Numbers:** 4 loops, 7:56 on average (2 within 6:00). Tests 536, plus
  live tests on Haiku: $0.0001 to extract facts, $0.00008 a summary.
- **Codex raised 6 findings, all fixed**: a slow database holding the
  reply, and 5 on the budget (oversized first, newest and tool messages, a
  cut tool call the provider would reject, the summary cache).
- **Learned:** memory is a bonus, so every step has a way out that keeps the
  reply; work after the response with `after()`; take the identity from the
  cookie, never the form; the history comes from the browser, so cut every
  part and keep it valid.
- **Open:** production needs the key and a hosted database; no memory decay
  or episodic memory yet.

[Full notes, with diagrams and how each piece works →](docs/days/day-10.md)

</details>

<details>
<summary><b>Day 11</b> · The investigation agent · PRs #96–#99</summary>

| Ticket | What                                                                     | PR  |
| ------ | ------------------------------------------------------------------------ | --- |
| WB-50  | `runAgent`: a ReAct loop without a framework; tool failures go back      | #96 |
| WB-51  | Each run stops at a step, dollar (`priceOf`) and time limit              | #97 |
| WB-52  | The investigation agent: policies first, findings with sources, a report | #98 |
| WB-53  | `/investigate` in the terminal, with a live test on Haiku                | #99 |

- **Numbers:** 4 loops, 6:58 on average (1 within 6:00). Tests 569. An
  investigation on Haiku: 4 steps, about $0.0012.
- **Codex raised 3 findings, all fixed**, all about work after the agent
  stopped: tools after the done tool, tools after the budget ran out, and a
  slow tool still running after the time limit.
- **Learned:** an agent is a loop you can read; a tool failure is
  information; a limit must stop the work, not only the wait; save findings
  as you go; only a real model tests the prompt (Haiku skipped the thoughts
  until the prompt said exactly what to write).
- **Open:** terminal only; keyword search; no memory between runs.

[Full notes, with diagrams and how each piece works →](docs/days/day-11.md)

</details>

<details>
<summary><b>Day 12</b> · The first workflows · PRs #102–#106</summary>

| Ticket | What                                                                         | PR   |
| ------ | ---------------------------------------------------------------------------- | ---- |
| WB-54  | The knowledge base tools in their own module; a tool's input is a `z.object` | #102 |
| WB-55  | `POST /api/intake`: a small model triages a message into a request           | #104 |
| WB-56  | A reply pipeline on the Claude Agent SDK: 3 subagents, hooks, guardrails     | #105 |
| WB-57  | `npm run explain`: the traced pipeline in the terminal, with a live test     | #106 |

- **Also:** `/admin/assistant` removed (#101); every test moved to a
  `__tests__/` folder beside its code (#103).
- **Numbers:** 4 loops, 7:10 on average. Tests 602. A triage costs $0.0003; a
  reply $0.065 with Sonnet writing and editing.
- **Codex raised 5 findings:** 3 fixed (a title limit, an unsourced paragraph,
  a loose APPROVED check), 2 false positives.
- **Learned:** no agent where the steps are fixed; the schema's descriptions
  are the rules; guardrails belong in code; a safety rule can hide the answer.
- **Open:** the pipeline and intake have no UI yet.

[Full notes, with diagrams and how each piece works →](docs/days/day-12.md)

</details>

<details>
<summary><b>Day 13</b> · Agentic retrieval · PRs #108–#114</summary>

| Ticket | What                                                                            | PR         |
| ------ | ------------------------------------------------------------------------------- | ---------- |
| WB-58  | A 52-document knowledge base in 5 sections; headings that stand alone           | #108       |
| WB-59  | Index by words (`tsvector`) and meaning (Voyage + pgvector); retries on a 429   | #109, #110 |
| WB-60  | `find`, `ls`, `cat`, `grep` by section; customers see `faq` and `policies` only | #111, #112 |
| WB-61  | `npm run compare:retrieval`: top-5 against the agent on 10 graded questions     | #113, #114 |

- **Result:** both ways got all 10 questions right; top-5 used 9,706 tokens
  ($0.0021), the agent 173,983 ($0.0218), about 18× for the same grade.
- **Numbers:** 5 timed loops, 12:50 on average. Tests 659. 206 chunks,
  indexed with Voyage in 3.2 s.
- **Codex raised 4 findings, all fixed:** a model's regex could stall the
  server (now RE2, linear time); the grading counted a document's path or a
  made-up anchor as a citation.
- **Learned:** write documents for the chunker; agentic retrieval buys reach,
  not accuracy, on a tidy corpus; put access in the tools; a rate limit is
  shared.
- **Open:** the refunds policy contradicts itself; harder questions would show
  where the agent earns its tokens.

[Full notes, with diagrams and how each piece works →](docs/days/day-13.md)

</details>

<details>
<summary><b>Day 14</b> · Web scraping and browser agents · PRs #116–#120</summary>

| Ticket | What                                                                           | PR         |
| ------ | ------------------------------------------------------------------------------ | ---------- |
| WB-62  | `npm run scrape`: records by Zod schema, following the page's next link        | #116       |
| WB-64  | The scraper on real pages; a live test reads 60 Hacker News stories            | #117, #120 |
| WB-63  | A headless Chrome kept in bounds: no request reaches this machine or the LAN   | #118       |
| WB-65  | `npm run browse`: a screenshot loop that reads an invoice from a legacy portal | #119       |

- **Result:** the portal's INV-4411 read word for word in 5 steps ($0.0018);
  a contact page, a listing and a JavaScript shop scraped with one schema.
- **Numbers:** tests 721. Loops 4:07 to 25:53 to the last review.
- **Codex raised 17 findings:** 7 fixed (DNS rebinding, credentials in an
  address, a stalled body, 4 in the scraper), 10 declined with a test or a
  reason.
- **Learned:** a schema outlives a selector; a browser is an attack surface,
  so send every request yourself; prove a finding before fixing it.
- **Open:** a hosted browser for production; neither tool is in the chat yet.

[Full notes, with diagrams and how each piece works →](docs/days/day-14.md)

</details>

<details>
<summary><b>Day 15</b> · The research analyst · PRs #123–#126</summary>

| Ticket | What                                                                               | PR   |
| ------ | ---------------------------------------------------------------------------------- | ---- |
| WB-66  | An analyst that delegates to 2 specialists (knowledge, web), each a tool           | #123 |
| WB-67  | `browse_site`: retry a crash once, else fall back to the page's text               | #124 |
| WB-68  | A typed log entry per step; `/investigate` splits the cost by agent                | #125 |
| WB-69  | Investigate on `/requests/<id>`: the report filed on the ticket, with its findings | #126 |

- **Result:** on a request about a US$240 refund, Investigate filed a sourced
  report in 35 s for $0.010 (11 findings). Investigate again replaced it.
- **Numbers:** tests 754. 4 stacked PRs, merged in one batch.
- **Codex and real runs:** 2 bugs found only against the real API (a prompt,
  and a duplicate tool result in `runAgent`); Codex raised 7 findings: 4 fixed,
  3 disproved in the code.
- **Learned:** an agent can be a tool; share findings, not histories; limits
  must nest; retry only what might work next time.
- **Open:** the hourly cap is per instance; the page has no login; a run
  blocks the request for up to 5 minutes.

[Full notes, with diagrams and how each piece works →](docs/days/day-15.md)

</details>

<details>
<summary><b>Day 16</b> · A voice interpreter and a video interpreter · PRs #129–#132</summary>

We built **2 interpreters**: the **voice interpreter** (`/voice`) hears a
caller, asks out loud and files the request; the **video interpreter**
(`npm run video`, and recordings on a request) turns a recording into a
timeline and answers questions about it with a time.

| Ticket | What                                                                          | PR   |
| ------ | ----------------------------------------------------------------------------- | ---- |
| WB-70  | Voice interpreter: the call as a pure state machine; cutting in is one branch | #129 |
| WB-71  | Voice interpreter: `/voice`, at most 2 questions, filed through intake        | #130 |
| WB-72  | Video interpreter: `npm run video`, ffmpeg frames into an m:ss timeline       | #131 |
| WB-73  | Video interpreter on `/requests/<id>`: a recording's timeline and questions   | #132 |

- **Result:** a call about a blank-printing printer was filed after 2
  questions as Operations, High; a 12-second recording became 3 spans in
  4.4 s, and "What did the second scene say?" got "At 0:04, … BRAVO".
- **Numbers:** tests 791. Live runs: $0.0004 (voice), $0.0010 (video).
  4 stacked PRs.
- **Codex and real runs:** Codex raised 10 findings on #130–#132: 5 fixed,
  5 disproved or declined; Chrome found the speech-service loop and the
  proxy's 10 MB body limit.
- **Learned:** put the rules where no browser is; let effects follow state;
  bound what a stranger's file can cost; retarget a stack before merging it.
- **Open:** no ffmpeg on Vercel yet; a real microphone test by hand.

[Full notes, with diagrams and how each piece works →](docs/days/day-16.md)

</details>

<details>
<summary><b>Day 17</b> · A document interpreter · PRs #136–#139</summary>

A **document interpreter**: an invoice, an email, a letter or a job posting
(a PDF, an image, a text or a page) becomes a typed record, with a
confidence per field. On `/requests/new`, **File it from a document** files
it for the right team, with **Check** on the doubtful fields.

| Ticket | What                                                                             | PR   |
| ------ | -------------------------------------------------------------------------------- | ---- |
| WB-74  | 4 Zod schemas, every field described, `nullable()` where a document is silent    | #136 |
| WB-75  | `extract`: the validation error back to the model, up to 3 calls; `classify`     | #137 |
| WB-76  | `npm run extract:eval`: 18 labeled documents, rendered by Chrome                 | #138 |
| WB-77  | Documents filed as requests: `/api/documents`, the upload, the Documents section | #139 |

- **Result:** `invoice-1` as a PDF became "Pay Acme Supplies Co. invoice
  INV-4471, USD 1,551.35" · Finance in 3.9 s; the eval read 18 of 18 kinds
  and 87 of 90 fields (97%, as the reference), for $0.012; the misses are free-text request lists.
- **Numbers:** tests 852, up from 791 on Day 16. Live runs: $0.0005 an email, $0.0014 the
  live test, $0.012 the eval.
- **Codex and real runs:** Codex raised 5 findings on #137 and #139: 4
  fixed, 1 disproved; Chrome found a request left without its record.
- **Learned:** descriptions are the prompt; feed the error back; a grader
  must fail things; trust bytes, not names.
- **Open:** see Check on a real doubtful document; a harder eval set.

[Full notes, with diagrams and how each piece works →](docs/days/day-17.md)

</details>

<details>
<summary><b>Day 18</b> · Durable workflows · PRs #143–#145</summary>

Documents go through a **durable workflow** on Inngest: each step is saved, a
doubtful document waits up to 3 days for a person, and a run goes on after a
restart. `/admin/inbox` takes a batch and shows each document's progress.

| Ticket | What                                                                         | PR   |
| ------ | ---------------------------------------------------------------------------- | ---- |
| WB-78  | Inngest, 3 typed events, `/api/inngest`, `npm run inngest`                   | #143 |
| WB-79  | The approval workflow: classify, extract, wait for a review, file            | #144 |
| WB-80  | `/admin/inbox`: upload, approve or reject, the outbox; the morning reminders | #145 |
| WB-81  | Inngest Cloud on Vercel; reading a document there still needs the AI key     | —    |

- **Result:** 4 documents at once, 3 filed and 1 waiting for a review. The
  server was killed mid-batch, and all 4 runs went on from the step they were on.
- **Numbers:** tests 896, up from 852 on Day 17.
- **Reviews:** a missing key failed open, and a repeated step could file twice;
  both fixed. Codex had no quota for #145.
- **Learned:** a step can run twice; start waiting before you ask; test on the
  deployed app.
- **Open:** no AI key in production, so documents end as Failed there; no sign-in.

[Full notes, with diagrams and how each piece works →](docs/days/day-18.md)

</details>

<details>
<summary><b>Day 19</b> · Production-ready · PRs #147–#150</summary>

Every model call is recorded with its cost, the system prompt has versions that
can be tested on part of the traffic and rolled back, and WorkBot tells the team
when calls fail or cost too much.

| Ticket | What                                                                  | PR   |
| ------ | --------------------------------------------------------------------- | ---- |
| WB-82  | A trace per model call, `/admin/traces`                               | #147 |
| WB-83  | Prompt versions and their split, `/admin/prompts`, the admin password | #148 |
| WB-84  | 12 golden cases and a judge, `npm run eval`                           | #149 |
| WB-85  | Hourly alerts, a limit per visitor, the Deploy guide                  | #150 |

- **Result:** versions 1 and 2 both score 1.00 on the golden cases, and a bad
  prompt 0.46. Caching cut the same call from $0.00029 to $0.00006.
- **Numbers:** tests 990, up from 896 on Day 18.
- **Reviews:** a visitor's full id reached the browser, and forbidden phrases
  punished good refusals; both fixed. Codex had no quota.
- **Learned:** measure before you tune; test the test; forbid a claim, not a word.
- **Open:** no AI key in production, by choice; no staging yet.

[Full notes, with diagrams and how each piece works →](docs/days/day-19.md)

</details>

<details>
<summary><b>Day 20</b> · The midpoint design · PRs #152–#154</summary>

No new features: WorkBot's architecture is written down, and the same parts became
a design, a plan and a 5-minute pitch for an online store with 10,000 support
tickets a day.

| Ticket | What                                                         | PR   |
| ------ | ------------------------------------------------------------ | ---- |
| WB-86  | [WorkBot's architecture](docs/architecture.md)               | #152 |
| WB-87  | [The support platform's design](docs/design/brief-a.md)      | #153 |
| WB-88  | Its feature plan, daily cost and pitch, in the same document | #154 |

- **Result:** an agent given only each document answered the course's questions.
- **Numbers:** about $98 a day of AI for the store, estimated, with a $250 budget.
  Tests 990, the same as Day 19.
- **Reviews:** a second message could refund twice; a comparison said $440 instead
  of $290; both fixed.
- **Learned:** give the document to someone who has nothing else; a fix needs a
  review too; compute the claim.
- **Open:** the pitch hasn't been given aloud; WorkBot still has no sign-in and no
  fallback for its model.

[Full notes →](docs/days/day-20.md)

</details>

<details>
<summary><b>Day 21</b> · One policy for 3 agents · PRs #156–#163</summary>

Claude Code, Codex and OpenCode work from the same rules, servers and skills, written in the
repository, and each of the day's tasks went to a different agent.

| Ticket | What                                                                         | PR   |
| ------ | ---------------------------------------------------------------------------- | ---- |
| WB-89  | One policy: `AGENTS.md`, `.claude/`, `.codex/`, `opencode.jsonc`             | #156 |
| WB-90  | [The company brain](brain/README.md): product, 16 decisions, customer, style | #157 |
| WB-91  | The issue form and PR template, written by Claude Code headless              | #161 |
| WB-92  | A test that the 3 configs stay in step, written by OpenCode                  | #162 |
| WB-93  | [The agentic development guide](docs/agentic-development.md)                 | #163 |

- **Result:** an agent answered from the brain alone and cited the decision; the config
  test found the Codex file wasn't valid TOML.
- **Numbers:** templates in 30 s ($0.42), the test in 234 s (free model). Tests 993.
- **Reviews:** `.env.production` was readable; 5 claims in the brain were wrong; all fixed.
- **Learned:** a config nobody checks is broken; a closed brief runs alone.
- **Open:** Codex needs the project trusted to prove it loads the config.

[Full notes →](docs/days/day-21.md)

</details>

<details>
<summary><b>Day 22</b> · A fleet of coding agents · PRs #219–#278</summary>

50 small tasks became 50 GitHub issues; agents in their own worktrees opened a PR each, and a merge queue
reviewed them with 4 reviewers, merged the approved ones and checked `main`.

| Ticket | What                                                                       | PR                           |
| ------ | -------------------------------------------------------------------------- | ---------------------------- |
| WB-94  | `/brief`, [50 briefs](docs/fleet/batch-1.md) and `fleet.mjs file`          | #219                         |
| WB-95  | The `brief-reviewer`; `/pr-review` ends with `Verdict:`                    | #220                         |
| WB-96  | `fleet.mjs dispatch` and `status`: an agent per issue, in its own worktree | #222                         |
| WB-97  | `fleet.mjs merge` and `run`, then `requeue` and `/linear-fleet`            | #224, #235, #239, #276, #278 |
| WB-98  | The run on 50 tasks, and [what it taught us](docs/fleet.md)                | 50 fleet PRs, #277           |

- **Result:** 50 of 50 merged, 43 by the fleet alone; start to merge median 48 min, p90 107 min.
- **Numbers:** 78 agent sessions for $22.17; 1 revert (a false one); 18 retries. Tests 1,175.
- **Reviews:** caught 3 real bugs CI let through, and an older flaw in the database MCP (WB-104).
- **Learned:** the brief is the contract and can be wrong; one laptop is not 6 CI runners.
- **Open:** the cloud lane needs the repo connected to Claude Code on the web.

[Full notes →](docs/days/day-22.md)

</details>

<details>
<summary><b>Day 23</b> · Agent frameworks compared · PRs #283–#297</summary>

Day 11's research agent on LangGraph.js, the Claude Agent SDK and the OpenAI Agents SDK, over one set of tools. The
fleet built it from the Linear tickets with `/linear-fleet`, in 3 waves.

| Ticket | What                                                                       | PR               |
| ------ | -------------------------------------------------------------------------- | ---------------- |
| WB-99  | 4 shared research tools, one prompt and result shape, 5 topics             | #283, #284, #285 |
| WB-100 | The agent as a LangGraph graph; a killed run continues from Postgres       | #288, #292       |
| WB-101 | The agent on the Claude Agent SDK, with a hook that counts tool calls      | #293             |
| WB-102 | A Researcher and a Writer on the OpenAI Agents SDK, with a remit guardrail | #294, #297       |
| WB-103 | `npm run frameworks` and [the comparison](docs/frameworks.md); D17         | #296             |
| WB-104 | The database MCP refuses more than one statement                           | #286             |

- **Choice (D17):** LangGraph.js for a new agent loop: the fewest tokens (about 9,000 a run) and resumable runs.
- **Fleet:** 8 tasks, all merged, 6 by the fleet alone; wave 2 went from PR to merge in 7 minutes.
- **Learned:** a fake model proves the shape, not the provider: the live run found 2 bugs the tests passed.
- **Fixed after:** OpenAI timed out on the vpn topic until each call got a 4,000-token cap.

[Full notes →](docs/days/day-23.md)

</details>

<details>
<summary><b>Day 24</b> · Providers, routing and fallbacks · PRs #299–#312</summary>

Every model call names its task, and one table chooses the model. A failed model hands the call to the task's next
route, and `OUTAGE` rehearses it. `npm run routes` measured each task on both sizes, and the numbers chose the table.

| Ticket | What                                                                   | PR                     |
| ------ | ---------------------------------------------------------------------- | ---------------------- |
| WB-105 | `modelFor(task)` and one routing table; `ROUTES`                       | #299                   |
| WB-106 | The fallback chain, `OUTAGE`, and the chat's outage message with Retry | #305, #310             |
| WB-107 | The triage eval, `spend()` and `npm run routes`                        | #304, #306, #309, #311 |
| WB-108 | Triage on Sonnet, [`docs/routing.md`](docs/routing.md) and D18         | #312                   |

- **Measured:** triage scored 0.77 on Haiku and 0.94 on Sonnet, so it moved; the chat (0.98 against 1.00) and
  extraction (0.97 both) stay on Haiku, at a seventeenth of the cost.
- **Fleet:** F59 to F62, all merged; 2 agents couldn't commit until the brief gave the exact command (#307).
- **Learned:** after a fallback, anything priced by the model asked is wrong: price by the model that answered.

[Full notes →](docs/days/day-24.md)

</details>

<details>
<summary><b>Day 25</b> · Evals as the merge gate · PRs #317–#344</summary>

Each eval grew to 30 reviewed cases, with a source and a smoke subset. A person scored 20 replies and the judge agreed
on all 20. `npm run eval -- --gate` decides a merge; CI runs it on every pull request, and `main` requires it.

| Ticket | What                                                                           | PR                                       |
| ------ | ------------------------------------------------------------------------------ | ---------------------------------------- |
| WB-109 | `source` and `smoke` on every case, `eval:generate`, 30 cases per eval         | #319, #320, #326, #327, #329             |
| WB-110 | The judge on Sonnet (D19), code checks first, the noise line, `eval:calibrate` | #318, #321, #328                         |
| WB-111 | The gate, the CI workflow, the gate in the fleet's queue, `/admin/evals`       | #330, #334, #335, #336, #339, #340, #341 |
| WB-126 | `npm run frameworks` keeps a history; `--note`, `--vs`, `--days`               | #344                                     |

- **Measured:** the chat went from 0.95 ± 0.07 to 0.99 ± 0.02 on the full suite after the prompt named sources by path
  and declined personal work.
- **Proved:** a prompt without tools failed the gate (chat 0.38, 2 hard failures) and GitHub blocked its merge; a
  prompt inviting guesses passed, which is the next case to write.
- **Learned:** most low scores were the criteria's fault, and the `main` ruleset had protected no branch until today.

[Full notes →](docs/days/day-25.md)

</details>

<details>
<summary><b>Day 26</b> · Architecture audit and 2 migrations · PRs #349–#358</summary>

WorkBot scored against 7 principles, each cost counted in files, deploys and failures. The 2 largest migrated: the
customer became one configuration file, and the research analyst's 2 specialists became one agent after a measurement
said they didn't pay for themselves.

| Ticket         | What                                                                        | PR         |
| -------------- | --------------------------------------------------------------------------- | ---------- |
| WB-139         | The diagram of everything that runs, and the counted cost of each principle | #349       |
| WB-140, WB-142 | `content/customer.json`, its schema, and every prompt and team read from it | #351, #353 |
| WB-141, WB-143 | `compare:agents` on 13 answer cases, with a rule written before the run     | #352, #355 |
| WB-144, WB-145 | `investigate` as one agent on Haiku; the comparison deleted                 | #357       |
| WB-146         | Before and after, D20, `brain/architecture/principles.md`                   | #358       |

- **Measured:** one agent on Haiku scored 0.98 against the delegation's 1.00, under the 0.04 noise, at $0.0023 a
  question against $0.0302; a new customer went from 13 files to 1.
- **Found:** one agent with the web tools and the internal documents in one context could leak them through a URL; the
  request page now reads only the customer's sections.
- **Learned:** write the decision rule before the table, and count files instead of estimating.

[Full notes →](docs/days/day-26.md)

</details>

<details>
<summary><b>Day 27</b> · A ticketing system through the vendor's MCP server · PRs #361–#378</summary>

WorkBot files and finds tickets in GitHub issues through GitHub's own MCP server, keeps a copy in Postgres pulled every
15 minutes, and writes each ticket or comment once per key. The 3 routes (the vendor's server, Composio, Nango) are
compared in `docs/integrations.md`, and D21 records the choice. The code came from the fleet (F70 to F75).

| Ticket                 | What                                                                              | PR               |
| ---------------------- | --------------------------------------------------------------------------------- | ---------------- |
| WB-147                 | The MCP client, the GitHub connection and `npm run github:probe`                  | #362, #364, #378 |
| WB-148                 | `tickets` and `syncs`, the 15-minute Inngest sync, `/admin/tickets`               | #367, #371, #372 |
| WB-149, WB-151, WB-152 | `once` per key (`filings`), and `find_ticket`, `file_ticket`, `comment_on_ticket` | #374, #375, #377 |
| WB-150                 | The comparison, D21 and the architecture                                          | #378             |

- **Measured:** connecting takes 0.7–0.8 s, listing the 11 tools 0.4–0.5 s, a page of issues 0.5–0.8 s; asked twice
  with one key, the chat filed ticket #2 once.
- **Found:** the probe had never run (top-level await under CommonJS), though its client's tests passed.
- **Learned:** run the command, not only its tests; and trust the tool log over the model's summary of it.

[Full notes →](docs/days/day-27.md)

</details>

<details>
<summary><b>Day 28</b> · The data layer under the integrations · PRs #386–#413</summary>

Every record from another system becomes one `Ticket` or `Contact`, the ticket copy stays fresh by a pull, GitHub's
webhook and a nightly reconciliation that each log their lag, ordered rules clean what has a right answer before the
model sees it, and public pages are cached with their age. `docs/data-layer.md` has the numbers, and D22 records the
choice. The code came from the fleet in 5 waves (F76 to F85).

| Ticket                    | What                                                                                  | PR                     |
| ------------------------- | ------------------------------------------------------------------------------------- | ---------------------- |
| WB-153 (WB-154, 155)      | `Ticket` and `Contact` in `unified.ts`, the `contacts` table, `find_contact`          | #389, #393             |
| WB-159 (WB-161, 162)      | `content/rules.json` and its engine, applied on the way in; invoices over $5,000 held | #387, #401, #402       |
| WB-156 (WB-157, 158, 160) | `ticket_events`, nightly reconciliation, `/api/github-webhook`, the lag cards         | #403, #407, #408, #411 |
| WB-163                    | `cache.ts` and `read_url`'s stated age, and the cache card                            | #388, #411             |
| WB-164                    | `docs/data-layer.md`, D22                                                             | #413                   |

- **Measured:** lag by pull 10.2 s (a button press), by webhook 13.4 min (a hand-run post), reconciliation 1 missed;
  a cached page in under 1 ms against 92–99 ms; extraction still 98% after the new invoice fields.
- **Found:** a schema migration skipped silently on a running dev server (#396, fixed in #412).
- **Learned:** prove a brief's file list with a trial run; a brief also carries the cost of what it asks for.

[Full notes →](docs/days/day-28.md)

</details>

<details>
<summary><b>Day 29</b> · Configuration as the behavior · PRs #415–#437</summary>

What changes by customer is configuration that code reads: settings in 3 levels (the product's defaults, the
customer's file chosen by `CUSTOMER`, then `ROUTES`), rules in a small language with a grammar, which the model may
propose and only a person approves, and kinds of record generated from short descriptions. A second customer, Harbor
Dental, came up from 2 files. `npm run check` runs as a cached Turborepo task graph. `docs/config.md` has the how-to,
and D23 records the choice. The fleet built 6 tasks (F86 to F91).

| Ticket                       | What                                                                                 | PR               |
| ---------------------------- | ------------------------------------------------------------------------------------ | ---------------- |
| WB-165 (WB-171, 174, 177)    | `settings.ts` and `resolve`, the customer out of client code, Harbor Dental          | #420, #429, #431 |
| WB-166 (WB-172, 175), WB-168 | The rule language and its `.rules` files; `npm run rule` with a dry run and approval | #421, #427, #437 |
| WB-167 (WB-173, 176)         | `npm run generate` and `--check`; vendors and locations from descriptions            | #422, #428, #430 |
| WB-169                       | `turbo.json`, cached locally and in CI                                               | #432             |
| WB-170                       | `docs/config.md`, D23                                                                | #436             |

- **Measured:** 37 lines of description became 16 files and 848 lines; the check takes 2m 35s cold and 258 ms warm on
  CI (9 of 9 tasks from cache); tests 1,474 → 1,603.
- **Found:** removing the customer from client code broke about 40 files in a trial run, so a person did it, not an agent.
- **Learned:** trial-run a brief to size it; configuration needs a schema, or it is code spread across files.

[Full notes →](docs/days/day-29.md)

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
