# Day 24: Providers, routing and fallbacks

> **Dec 22** · PRs [#299](https://github.com/arthurjansen-plank/plank-fde-training/pull/299)–[#312](https://github.com/arthurjansen-plank/plank-fde-training/pull/312) · Linear WB-105 to WB-108
>
> Every model call now names its task, and one table chooses the model. A task's later routes take over when its
> first model fails, and `OUTAGE` rehearses that on a laptop. `npm run routes` measured each task on both sizes. The
> numbers moved triage to Sonnet and kept the rest on Haiku (D18).

**Contents**

1. [What we built](#1-what-we-built)
2. [One routing table (WB-105)](#2-one-routing-table-wb-105)
3. [Fallbacks and the outage rehearsal (WB-106)](#3-fallbacks-and-the-outage-rehearsal-wb-106)
4. [Measuring the routes (WB-107)](#4-measuring-the-routes-wb-107)
5. [The choice (WB-108)](#5-the-choice-wb-108)
6. [The fleet's part](#6-the-fleets-part)
7. [Checked in the browser](#7-checked-in-the-browser)
8. [Numbers](#8-numbers)
9. [What we learned](#9-what-we-learned)
10. [Open](#10-open)

---

## 1. What we built

| Ticket | What                                                                                       | PRs                    |
| ------ | ------------------------------------------------------------------------------------------ | ---------------------- |
| WB-105 | `modelFor(task)` and one routing table; `ROUTES` replaces `CHAT_PROVIDER` and `CHAT_MODEL` | #299                   |
| WB-106 | `chain` falls back on a transient failure; `OUTAGE`; the chat's outage message and Retry   | #305 (fleet), #310     |
| WB-107 | The triage eval, the document eval in `src/lib`, `spend()`, and `npm run routes`           | #304, #306, #309, #311 |
| WB-108 | Triage on Sonnet, [`docs/routing.md`](../routing.md) and D18                               | #312                   |

Also: #307 (the day's fleet briefs, and the agents' commit command) and #308 (Day 23's OpenAI timeout, fixed with a
token cap).

## 2. One routing table (WB-105)

A call site names one of 8 tasks: chat, generate, research, summarize, extract, triage, read or judge. `routes` in
`src/lib/routing.ts` gives each task its routes in order. A route is a provider and a size (`anthropic/small`), and
`MODEL_SIZES` in `providers.ts` holds the ids, so no model id is left in application code. `ROUTES` puts a route
first for a task; a bad pair stops the app, listing the tasks and routes.

## 3. Fallbacks and the outage rehearsal (WB-106)

`modelFor` wraps a task's routes in `chain`. A 5xx, a 429 or a lost connection goes to the next model before a
stream starts; a 400 or a 401 fails at once. `OUTAGE=claude-haiku-5-5` (or `anthropic`) makes a model fail before
any request. Its reason, "Simulated outage of claude-haiku-5-5", is the one error message the traces keep.

| `OUTAGE`           | What the chat did in Chrome                                                                  |
| ------------------ | -------------------------------------------------------------------------------------------- |
| `claude-haiku-5-5` | Answered "25 days"; the traces show each Haiku call failing in 0.0 s, then Sonnet's          |
| `anthropic`        | "WorkBot cannot reach its model right now. Try again in a minute.", Retry, the question kept |

A turn with no reply isn't sent to memory. The review found one real bug: after a fallback, the cost log still priced
the reply at the first model's rate. `pricedId` now prices by the model that answered.

## 4. Measuring the routes (WB-107)

`npm run routes -- --runs 2` runs 3 evals on both sizes of each provider. Each cell's cost and p95 come back from the
traces with `spend()`, under the `routes` tenant. The judge is traced as `judge`, so its cost isn't charged to the
route it grades.

| Task    | Haiku | Sonnet | $/case, Haiku | $/case, Sonnet |
| ------- | ----: | -----: | ------------: | -------------: |
| chat    |  0.98 |   1.00 |       $0.0012 |        $0.0199 |
| triage  |  0.77 |   0.94 |       $0.0001 |        $0.0028 |
| extract |  0.97 |   0.97 |       $0.0007 |        $0.0120 |

The run made 371 calls for $1.04, the same total `/admin/traces` shows. The OpenAI rows read "no key".

## 5. The choice (WB-108)

Triage moved to Sonnet: Haiku lost 23% of the points (team or priority) and Sonnet 6%, a gap 8 times the spread. A
request on the wrong team costs a person far more than $0.0028. The chat and extraction stay on Haiku: within one
spread of Sonnet, at a seventeenth of the cost. D18 records it, and D15 is superseded in part.

## 6. The fleet's part

`/linear-fleet` split WB-106 and WB-107 into 4 briefs, F59 to F62.

| Task | What                       | Result                                                                     |
| ---- | -------------------------- | -------------------------------------------------------------------------- |
| F59  | `chain` and `isTransient`  | Code and tests done; the commit refused (a heredoc); committed by a person |
| F60  | 12 labeled triage messages | The same                                                                   |
| F61  | The document eval moved    | Merged alone, after the brief gave the exact commit command (#307)         |
| F62  | `spend()`                  | Merged alone                                                               |

## 7. Checked in the browser

After WB-105, Playwright on Chrome tried every main flow against `next dev`: 2 chat answers, a generated dashboard, a
request from the form, an invoice PDF filed to Finance, the Team and Status filters, a policy page and the traces.
The traces showed the chat on Haiku and the dashboard on Sonnet. The 4 failures on the first try were the test
script's own assumptions, not the app.

## 8. Numbers

| What                   | Value                                        |
| ---------------------- | -------------------------------------------- |
| Measuring run          | 371 calls, $1.04, exit 0                     |
| Triage, Haiku → Sonnet | 0.77 → 0.94, $0.0001 → $0.0028 a message     |
| Fleet tasks            | 4, all merged (2 alone, 2 committed by hand) |
| Tests                  | 1,214 → 1,243                                |

## 9. What we learned

- **A cheap model can be the expensive choice.** Triage on Haiku saved $0.0027 a message and put 1 point in 4 wrong.
- **Measure before routing.** The chat and extraction showed no gap, so Sonnet there would have been 17 times the cost
  for nothing.
- **A fallback changes who answered.** Anything priced or logged by the model asked, not the model that answered,
  is wrong after a fallback.
- **An agent's brief must name the exact command its permissions allow.** "Make one commit" let 2 agents write ones
  they couldn't run.

## 10. Open

- No OpenAI key: the 6 OpenAI rows are empty, and an Anthropic outage still reaches the person.
- Summarize, read, generate, research and judge have no eval of their own yet; their routes rest on reasons, not
  numbers.
