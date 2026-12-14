# Day 12: The first workflows

> **Dec 14** · PRs [#102](https://github.com/arthurjansen-plank/plank-fde-training/pull/102)–[#106](https://github.com/arthurjansen-plank/plank-fde-training/pull/106) · Linear WB-54 to WB-57
>
> Two jobs that need more structure than one agent. A message sent to
> WorkBot becomes a **triaged request** in the queue: a plain function with 2
> fixed steps, because a task whose steps never change does not need an
> agent. A customer's question becomes an **approved reply**: 4 agents on the
> Claude Agent SDK, where a researcher, a writer and a safety editor each do
> one part, an orchestrator runs them and sends drafts back, and guardrails
> written as code reject a bad result.

**Contents**

1. [The idea in one minute](#1-the-idea-in-one-minute)
2. [How it fits together](#2-how-it-fits-together)
3. [Step 1: shared knowledge tools (WB-54)](#3-step-1-shared-knowledge-tools-wb-54)
4. [Step 2: intake, a workflow without an agent (WB-55)](#4-step-2-intake-a-workflow-without-an-agent-wb-55)
5. [Step 3: agents, hooks and guardrails (WB-56)](#5-step-3-agents-hooks-and-guardrails-wb-56)
6. [Step 4: npm run explain (WB-57)](#6-step-4-npm-run-explain-wb-57)
7. [Also today](#7-also-today)
8. [What Codex found](#8-what-codex-found)
9. [How to run it, test it and change it](#9-how-to-run-it-test-it-and-change-it)
10. [Numbers](#10-numbers)
11. [What we learned](#11-what-we-learned)
12. [Open](#12-open)
13. [File map](#13-file-map)

---

## 1. The idea in one minute

| Job                                   | Steps known in advance?                       | Built as                         | Why                                                       |
| ------------------------------------- | --------------------------------------------- | -------------------------------- | --------------------------------------------------------- |
| A message becomes a request           | Yes: triage, then file                        | A plain function (`intake`)      | Nothing for a model to decide about _what_ happens        |
| A ticket's question is investigated   | No                                            | One agent, our own loop (Day 11) | The path depends on what it finds                         |
| A customer's question becomes a reply | Roughly: research, write, check, maybe revise | 4 agents on the Claude Agent SDK | Specialists, different models, a check before it goes out |

The multi-agent pattern here is an **orchestrator** running a **pipeline**:
the manager agent hands each part to a specialist, and one agent's output
feeds the next. The other patterns from the course (swarm: many in
parallel; debate: agents argue, a judge picks) are not built.

**Framework or own loop?** Day 11 wrote the loop by hand to learn it. Today
the SDK runs the agents, and our code only defines them and watches them:
hooks, guardrails and the trace come built in.

---

## 2. How it fits together

```mermaid
flowchart LR
  M["POST /api/intake { message }"] --> T["triage: Haiku fills the Triage schema"]
  T --> N["NewRequest (the form's schema)"]
  N --> C["createRequest"]
  C --> R["201 { request } and request_submitted (channel: api)"]
```

```mermaid
sequenceDiagram
  participant O as Orchestrator (Haiku)
  participant R as researcher (Haiku)
  participant K as knowledge MCP server
  participant W as writer (Sonnet)
  participant E as editor (Sonnet)
  O->>R: the question
  R->>K: search_knowledge_base, read_policy
  R-->>O: facts, each with a [source]
  Note over O: guardrail: every fact sourced?
  O->>W: question + facts
  W-->>O: draft
  O->>E: question + facts + draft
  E-->>O: REVISE + numbered edits
  Note over O: guardrail: edits numbered?
  O->>W: draft + edits
  W-->>O: new draft
  O->>E: new draft
  E-->>O: APPROVED
```

---

## 3. Step 1: shared knowledge tools (WB-54)

The pipeline's researcher needs the same tools as Day 11's investigation
agent, so `searchKnowledgeBase` and `readPolicy` moved to
`src/lib/knowledge-tools.ts`. The investigation agent imports them, and its
own file defines 2 tools instead of 4. The tests passed unchanged.

`Tool`'s input became a `z.ZodObject` (generic over its shape), because the
Agent SDK builds a tool from a schema's `.shape`, the map of its fields.
Every tool already had an object input; one type in the web chat changed.

---

## 4. Step 2: intake, a workflow without an agent (WB-55)

`src/lib/intake.ts`:

| Function                 | Does                                                                                  |
| ------------------------ | ------------------------------------------------------------------------------------- |
| `Triage`                 | `title`, `body`, `team`, `priority`; each field's description holds the rule          |
| `triage(message, model)` | `generateText` with `Output.object({ schema: Triage })` on the small model            |
| `toNewRequest(result)`   | Through `NewRequest`, the form's schema; a title over 120 or a body over 2,000 is cut |
| `intake(message, model)` | `triage`, then `createRequest`                                                        |

**The business rules live in the field descriptions**, the instructions the
model reads for each field:

- **team:** finance owns money (expenses, invoices, purchasing, refunds over
  a support agent's limit); support owns a customer's case; operations owns
  everything else, the default.
- **priority:** high when work or a customer is blocked now, low for a
  nice-to-have, medium otherwise.
- **body:** the sender's words, without the greeting, sign-off and signature.

`POST /api/intake` takes `{ message }` of 10 to 10,000 characters. It answers:

- 201 with the request;
- 400 with the issues;
- 413 for a body over 64 KB;
- 429 under the chat's per-visitor limit, since the route is public and calls
  a model;
- 502 when the triage is unusable, in which case nothing is filed.

`request_submitted` now carries `channel: "api"` (the form sends `"form"`).

```text
$ curl -X POST localhost:3000/api/intake -H 'content-type: application/json' \
  -d '{"message":"Good morning,\n\nMy laptop screen ... goes black every few minutes, so I cannot finish the month-end reports due Friday...\n\nBest regards,\nSam Lee"}'
201 {"request":{"title":"Laptop screen flickers and goes black every few minutes, blocking month-end reports",
     "team":"operations","priority":"high", ...}}
```

The course says "high or normal"; our scale is low/medium/high, so normal is
medium.

---

## 5. Step 3: agents, hooks and guardrails (WB-56)

`src/lib/explainer.ts`, on `@anthropic-ai/claude-agent-sdk`.

### The agents

| Agent        | Model  | Tools                                  | Prompt in one line                                                         |
| ------------ | ------ | -------------------------------------- | -------------------------------------------------------------------------- |
| orchestrator | Haiku  | `Agent` only                           | Run researcher → writer → editor; revise at most twice; end with a verdict |
| researcher   | Haiku  | `search_knowledge_base`, `read_policy` | One fact per line, each ending with its `[source]`                         |
| writer       | Sonnet | none                                   | Only the facts; stay on the question; explain the policy rule              |
| editor       | Sonnet | none                                   | `APPROVED` alone, or `REVISE` with numbered edits                          |

The knowledge tools reach the SDK through an **in-process MCP server**
named `knowledge` (`createSdkMcpServer`, the Day 5 protocol inside our own
process); `sdkToolFrom` turns a `Tool` into an SDK tool from its `.shape`.

### The hooks: code at the door between agents

The orchestrator starts each subagent through the SDK's `Agent` tool, so a
hook on that tool sees every handoff.

| Hook         | When                        | Does                                                                                                 |
| ------------ | --------------------------- | ---------------------------------------------------------------------------------------------------- |
| `foreground` | Before each `Agent` call    | `updatedInput` with `run_in_background: false`: the orchestrator gets the answer, not a task         |
| `guardrail`  | After each `Agent` call     | `decision: "block"` with a reason for a fact with no `[source]` or a `REVISE` with no numbered edits |
| `recorder`   | Before and after every tool | One trace event: time, agent, handoff / returned / tool / result                                     |

A blocked result goes back to the orchestrator with the reason, and it runs
that subagent again. The guardrails are code, not a model: they can't be
talked out of a rule.

### The run's settings

`explainerOptions()` turns off every built-in tool but `Agent`, allows only
the knowledge tools, and loads no project settings (`settingSources: []`),
so the repo's CLAUDE.md and its Prettier hook stay out of the pipeline.
`model` puts every agent on one model, for a cheap run.

### The first reply left out the answer

The first real run was approved but never said _why_ the refund was $200:
the writer's prompt banned "internal details", and the refund approval
limits fell under it. The writer and editor prompts now say that explaining
the policy rule (its limits, who approves) is expected; only people's names
and internal tools stay out.

---

## 6. Step 4: npm run explain (WB-57)

`explain(question, on, run = query, model?)` returns
`{ approved, reply, trace, cost, turns }`, plus `error` when the run stops
on a limit. `run` is the SDK's `query`, or in tests a scripted generator
that plays the SDK and runs the real hooks from the options.

```text
$ npm run explain "Why was my refund only $200 when I paid $250?"
  2.3s  orchestrator → researcher
  3.5s  researcher   ⚙ search_knowledge_base
  5.2s  researcher   ⚙ read_policy
  8.0s  orchestrator ← researcher
 12.4s  orchestrator → writer
 22.7s  orchestrator → editor
 33.2s  orchestrator → writer
 38.4s  orchestrator → editor

APPROVED

Hello, ... The $200 figure does appear in our policy, but only as an
approval limit. Support agents can refund up to US$200 per order without
approval. Refunds from US$200.01 to US$1,000 need a team lead's approval ...

(6 turns · $0.0646)
```

`parseVerdict` approves only `APPROVED` alone on the first line followed by
a reply; anything else is `NOT APPROVED`, for a person to check.

---

## 7. Also today

- **#101:** `/admin/assistant` removed. It was the same `Chat` on the same
  `/api/chat` as `/chat`, with one conversation that wasn't kept.
- **#103:** every test moved into a `__tests__/` folder beside its code
  (69 files, `git mv`); the code stayed where it was. Next.js skips folders
  that start with `_`, so no test becomes a route.
- **Linear:** the acceptance criteria of WB-46 to WB-55 were ticked (35
  boxes), and done tickets now get their boxes ticked when they close.

---

## 8. What Codex found

| PR   | Finding                                                                  | Outcome                                                               |
| ---- | ------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| #104 | The title description said under 80 characters, the code cut at 120      | Fixed: the description states the 120 the code enforces               |
| #104 | Broken JSON would answer 413                                             | False positive: `readJsonBody` returns `null` for it; a test gets 400 |
| #105 | A researcher fact written as a plain sentence passed without a source    | Fixed: every non-heading line needs a `[source]`                      |
| #105 | `claude-haiku-5-5` and `claude-sonnet-5-5` are invalid model ids (twice) | False positive: the same ids as `providers.ts`; real runs worked      |
| #106 | Any text starting with `APPROVED` counted as approved                    | Fixed: `APPROVED` alone, then a non-empty reply                       |

---

## 9. How to run it, test it and change it

- **Intake:** `npm run dev`, then the `curl` above (keep the JSON on one
  line, or write line breaks as `\n`).
- **The pipeline:** `npm run explain "<question>"`, or
  `npm run explain -- --model claude-haiku-5-5 "<question>"` for about $0.03.
- **The hook tests:** `npm test -- src/lib/__tests__/explainer.test.ts --reporter=verbose`.
- **Live:** `npm run test:live -- src/lib/__tests__/intake.live.test.ts src/lib/__tests__/explainer.live.test.ts`.
- **A new team or priority rule:** change the description in `Triage`.
- **A new guardrail:** a check in `guardrail` that returns
  `{ decision: "block", reason }`, and a test that calls it directly.

---

## 10. Numbers

| Loop (branch → merge) | Coding | Total  | Review rounds |
| --------------------- | ------ | ------ | ------------- |
| WB-54 knowledge tools | 3:33   | 5:15   | 1             |
| WB-55 intake          | 5:46   | 8:42   | 2 (Codex: 2)  |
| WB-56 pipeline        | 2:48\* | 4:50\* | 2 (Codex: 2)  |
| WB-57 explain         | 7:02   | 9:51   | 2 (Codex: 1)  |
| **Average**           | 4:47   | 7:10   |               |

\* The WB-56 branch was started after the code was written, so its clock
missed most of the coding; the real time was longer.

- Tickets within the 6:00 target: 2 of 4 as measured (WB-54, WB-56\*).
- Tests: **602** offline at the end of the day; 14 live tests.
- Costs: a triage on Haiku **$0.0003**; the pipeline **$0.03** all on Haiku,
  **$0.065** with Sonnet writing and editing (6 turns, about 40 seconds).
- Code: about 1,700 lines added under `src/` and `cli/` (86 files, the
  test move included).
- Codex: 5 findings; 3 fixed, 2 false positives.

---

## 11. What we learned

- **No agent where the steps are fixed.** Intake is 2 known steps; a plain
  function is cheaper, faster and easier to test than an agent.
- **A schema's descriptions are the rules.** With structured output, the
  model reads each field's description; that is where "who owns what" goes.
- **Guardrails belong in code.** A model can be argued with; a regular
  expression that wants a `[source]` can't. The orchestrator gets the
  reason and fixes the step.
- **Hooks on the handoff tool see everything.** One matcher on `Agent`
  gives the foreground switch, the guardrail and the trace.
- **A safety rule can hide the answer.** "No internal details" removed the
  refund limit, the very thing the customer asked about. Say what _is_
  allowed, not only what isn't.
- **Accept only the exact form.** "Starts with APPROVED" let a malformed
  answer through; an exact header and a non-empty reply don't.

---

## 12. Open

- **The pipeline is terminal only:** no route sends a reply to a customer.
- **Intake has no UI:** it is an API; nothing in the app posts to it yet.
- **The guardrails check form, not truth:** a `[source]` must exist, but no
  code checks that the fact is in that policy (the editor does, as a model).
- **Day 23** builds the same pipeline on LangGraph.js and the OpenAI Agents
  SDK, to compare.
- A malformed JSON body on `/api/intake` still says "expected object,
  received null"; a clearer message is offered, not built.
- Production still needs `ANTHROPIC_API_KEY` and a hosted Postgres on Vercel.

---

## 13. File map

| File                                  | Role                                                                             |
| ------------------------------------- | -------------------------------------------------------------------------------- |
| `src/lib/knowledge-tools.ts`          | `searchKnowledgeBase`, `readPolicy`, shared by every agent                       |
| `src/lib/tools.ts`                    | `Tool<Shape>`: the input is always a `z.ZodObject`                               |
| `src/lib/intake.ts`                   | `Triage`, `triage`, `toNewRequest`, `intake`                                     |
| `src/app/api/intake/`                 | `route.ts` and `types.ts`: `POST /api/intake`                                    |
| `src/lib/analytics.tsx`               | `request_submitted` gains `channel`                                              |
| `src/lib/explainer.ts`                | Agents, prompts, MCP server, hooks, `explainerOptions`, `explain`, `formatTrace` |
| `cli/explain.ts`                      | `npm run explain`                                                                |
| `src/lib/__tests__/explainer.test.ts` | The hooks, called directly                                                       |
| `src/lib/__tests__/explain.test.ts`   | End to end on a scripted run                                                     |
| `src/lib/__tests__/*.live.test.ts`    | `intake.live` and `explainer.live` on Haiku                                      |
