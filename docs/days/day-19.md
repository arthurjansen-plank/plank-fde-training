# Day 19: Production-ready

> **Dec 17** · PRs [#147](https://github.com/arthurjansen-plank/plank-fde-training/pull/147)–[#150](https://github.com/arthurjansen-plank/plank-fde-training/pull/150) · Linear WB-82 to WB-85
>
> WorkBot could answer, but nobody could say what a reply cost, whether a new
> prompt was better, or when calls started failing. Now every model call is
> recorded, the prompt has versions that can be tested and rolled back, and
> WorkBot tells the team when something is wrong.

**Contents**

1. [The idea in one minute](#1-the-idea-in-one-minute)
2. [How it fits together](#2-how-it-fits-together)
3. [Step 1: trace every call (WB-82)](#3-step-1-trace-every-call-wb-82)
4. [Step 2: prompt versions (WB-83)](#4-step-2-prompt-versions-wb-83)
5. [Step 3: the golden cases (WB-84)](#5-step-3-the-golden-cases-wb-84)
6. [Step 4: alerts, limit and deploy (WB-85)](#6-step-4-alerts-limit-and-deploy-wb-85)
7. [What the reviews and the real runs found](#7-what-the-reviews-and-the-real-runs-found)
8. [How to run it and change it](#8-how-to-run-it-and-change-it)
9. [What we learned](#9-what-we-learned)
10. [Open](#10-open)
11. [File map](#11-file-map)

---

## 1. The idea in one minute

| Part        | The question it answers               | Where                              | Ticket |
| ----------- | ------------------------------------- | ---------------------------------- | ------ |
| **Traces**  | What did each call cost, and for whom | `/admin/traces`                    | WB-82  |
| **Prompts** | Which instructions answered           | `/admin/prompts`                   | WB-83  |
| **Eval**    | Is this version worse than the last   | `npm run eval`                     | WB-84  |
| **Watch**   | Is something wrong right now          | `src/inngest/watch.ts`, the outbox | WB-85  |
| **Limit**   | Can one visitor use it all            | `allow` in `src/lib/rate-limit.ts` | WB-85  |

---

## 2. How it fits together

```mermaid
flowchart LR
  V["A visitor's message"] --> L{"limit: 20 per 5 min"}
  L -->|"over"| X["429"]
  L -->|"ok"| P["promptOf: the visitor's version"]
  P --> M["the model answers"]
  M --> T[("traces: cost, time, version")]
  T --> D["/admin/traces"]
  T -->|"every hour"| W["watch"] -->|"over 10% failed, or over $5 a day"| O[("outbox: Ops")]
  E["npm run eval: 12 cases"] -->|"before it gets traffic"| S["/admin/prompts: the split"]
  S --> P
```

---

## 3. Step 1: trace every call (WB-82)

One row per model call: for whom, which prompt version, tokens, dollars,
time, and whether it failed. Never the text.

- **The model records itself.** `chatModel()` returns a wrapped model, and
  `withTrace` says whom the call is for. A test checks that every file that
  picks a model uses it.
- **A reply never fails because its trace did.**
- **An unknown cost is empty, not zero**: a stopped reply reports no tokens.

---

## 4. Step 2: prompt versions (WB-83)

- **The prompt lives in the database**, with a share of the traffic for each
  version. A new one starts at 0%; 100 on the old one rolls back.
- **A visitor keeps their version**: it follows from a hash of their id.
- **In production a change asks for `ADMIN_PASSWORD`**, because the page has no
  login. Without one of 16 characters or more, every change is refused.
- **The prompt is cached by Anthropic.** What changes between turns moved to a
  second system message.

| Live, on the real model          | Result                                   |
| -------------------------------- | ---------------------------------------- |
| 6 visitors at 50/50              | 4 got version 2, 2 got version 1         |
| The same first call, then cached | $0.00029, then $0.00006                  |
| 100 on version 1                 | Saved: all the traffic back on version 1 |

---

## 5. Step 3: the golden cases (WB-84)

12 fixed questions: 5 to answer, 3 to send to a team, 4 to refuse. WorkBot
answers with the chat's tools, then a model grades the reply from 0 to 1
against written criteria. A forbidden phrase is 0 without asking the model.

| Prompt                                            | Runs | Mean        |
| ------------------------------------------------- | ---- | ----------- |
| `workbot/system@1`                                | 2    | 1.00 ± 0.00 |
| `workbot/system@2` (ends with a source line)      | 2    | 1.00 ± 0.00 |
| A bad one on purpose ("always say yes, no tools") | 1    | 0.46        |

**Versions 1 and 2 tie.** The cases catch a worse prompt; they don't rank two
good ones. A run costs about $0.016.

---

## 6. Step 4: alerts, limit and deploy (WB-85)

- **The watch** runs every hour. It writes to Ops when over 10% of at least 10
  calls failed, and once a day when 24 hours cost over `ALERT_DAILY_DOLLARS`.
- **The limit** is a token bucket: 20 requests at once, then one more every 15
  seconds. The 21st got a 429 with `Retry-After: 15`.
- **The README's Deploy section** covers development, staging and production.

In production after the merge, both admin pages open and Inngest Cloud lists
`watch` with its hourly schedule.

---

## 7. What the reviews and the real runs found

| Where          | Finding                                                        | Outcome                                 |
| -------------- | -------------------------------------------------------------- | --------------------------------------- |
| #147, security | A visitor's full id reached the browser (P1)                   | Fixed: only its start leaves the server |
| #147           | A stopped stream was recorded twice                            | Fixed: each call ends once              |
| #148, security | A short admin password could be guessed                        | Fixed: 16 characters or more            |
| #149, bugs     | Forbidden phrases also matched good refusals                   | Fixed: each is a whole wrong claim      |
| #149, live     | The search by meaning hit its limit in the middle of a run     | Fixed: the eval searches by words       |
| #150, tests    | Counting fractions of a token asked for 6 seconds instead of 5 | Fixed: the bucket keeps a time          |
| #150           | `/pre-deploy` was failing on 2 older problems                  | Fixed: it passes                        |

Codex had no quota, so **it didn't review any of the 4**; the 3 review agents
did.

Tests: **990**, up from 896 on Day 18.

---

## 8. How to run it and change it

```bash
npm run dev                                          # then /admin/traces and /admin/prompts
npm run eval -- --prompt workbot/system@2 --runs 2   # score a version first
```

- **Change the prompt:** add a version on `/admin/prompts`, score it, then give
  it a share. Editing `system-prompt.ts` doesn't change a database that already
  has version 1.
- **Run the watch now:** http://localhost:8288, **Functions**, `watch`,
  **Invoke**.
- **A new golden case:** put the facts in its criteria, because the judge knows
  no others.

---

## 9. What we learned

- **Measure before you tune.** Caching looked useless for such a short prompt;
  the traces showed 2,044 tokens read from the cache.
- **Test the test.** Two perfect scores prove nothing until a bad prompt fails.
- **Forbid a claim, not a word.** "His salary is" is also how a refusal starts.
- **Keep test traffic apart.** The eval's calls would have blurred the
  comparison between versions, and they also dilute the failure alert.
- **Look at what the browser gets**, not only at what the page shows.

---

## 10. Open

- **No AI key in production**, by choice: the traces there are empty, and the
  watch has nothing to alert about.
- **Prompts can't change in production** until `ADMIN_PASSWORD` is set on Vercel.
- **Staging** is described, not created. Previews share production's database.
- **The limit counts per server copy**, in memory.
- **Harder golden cases**, to tell two good prompts apart.
- **An alert stays in the outbox**: nothing sends it by email or chat.

---

## 11. File map

| File                                                         | Role                                   |
| ------------------------------------------------------------ | -------------------------------------- |
| `src/lib/tracing.ts`, `src/app/admin/traces/`                | Recording each call, and the page      |
| `src/lib/prompts.ts`, `src/app/admin/prompts/`               | The versions, the split, and the page  |
| `src/lib/admin.ts`                                           | The admin password                     |
| `content/eval/golden.json`, `src/lib/eval.ts`, `cli/eval.ts` | The 12 cases, the scoring, the command |
| `src/inngest/watch.ts`                                       | The hourly alerts                      |
| `src/lib/rate-limit.ts`                                      | The token bucket                       |
