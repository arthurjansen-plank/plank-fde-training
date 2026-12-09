# Day 6: Model providers, a system prompt and a terminal chat

Dec 8–9 · PRs #58–#65 · Linear WB-27 to WB-30

## What we built

| Ticket | What                                                                  | PR  |
| ------ | --------------------------------------------------------------------- | --- |
| —      | `/linear-issue`, a skill that drafts Linear issues, asks, creates     | #58 |
| —      | The Day 6 issues in the backlog                                       | #59 |
| WB-27  | Anthropic and OpenAI behind one `Provider` (`src/lib/providers.ts`)   | #60 |
| WB-28  | WorkBot's system prompt (`src/lib/system-prompt.ts`)                  | #61 |
| —      | The backlog caught up: WB-28 done, WB-25 and WB-26 added              | #62 |
| WB-29  | A terminal chat, `npm run chat`, with `/model`, `/system` and `/cost` | #64 |
| WB-30  | Live tests on the real API, `npm run test:live`                       | #65 |

- **Providers** (#60): `anthropic()` and `openai()` return the same
  `Provider`: `stream(completion, onText)` streams the reply and resolves
  with the tokens used. Each lists its models with the published price per
  million tokens. The SDKs retry rate limits 3 times. Tests run each SDK for
  real over a fake `fetch` that answers with recorded Server-Sent Events.
- **System prompt** (#61): 169 words in 4 parts: who WorkBot is, where its
  answers come from (company documents, named, or the team to ask), what it
  never does (an unsourced limit, one employee's personal details to
  another, an approval) and how it writes. A test checks it names the owner
  team of every policy.
- **Terminal chat** (#64): a `Session` holds the history and the cost of
  each turn; `cli/chat.ts` is only the loop around it. A failed turn leaves
  nothing in the history; `/model openai gpt-5.4-mini` switches provider and
  keeps the conversation; `/cost` prices each turn by the model that
  answered it and names any model with no price.
- **Live tests** (#65): `vitest.live.config.ts` runs only
  `src/**/*.live.test.ts`, with just the model keys from `.env.local`.
  `npm test` and CI skip them, so they stay offline and free.
- **`/linear-issue`** (#58): turns a task into issues with 2 to 4 criteria,
  a size, a day label and a due date, shows them for approval, then creates
  them in Linear and copies them into `docs/backlog.md`. Day 6 and Day 7's
  issues were made with it.

## Numbers

| Loop (branch → merge)       | Coding | Total    |
| --------------------------- | ------ | -------- |
| `/linear-issue` skill       | 1:29   | **3:00** |
| Day 6 issues in the backlog | 0:27   | **1:45** |
| WB-27 providers             | 4:36   | 6:33     |
| WB-28 system prompt         | 4:07   | **5:29** |
| Backlog: WB-28 done         | 0:26   | **2:07** |
| Backlog: WB-25 and WB-26    | 1:27   | **2:57** |
| WB-29 terminal chat         | 3:49   | **5:17** |
| WB-30 live tests            | 1:49   | **3:07** |
| **Average**                 | 2:16   | **3:47** |

- 7 of 8 loops within the 6:00 target; the 4 ticket loops averaged 5:07.
- Tests: from 230 to 261 offline, plus 3 live.
- Real calls cost almost nothing: the first Haiku reply ("Blue") $0.000005,
  the system prompt's two refusals $0.000167, a chat with a model switch
  $0.000130.
- Codex review caught one bug: the OpenAI SDK throws when it is built
  without a key, so listing the models failed too. Clients are now made on
  the first call (#60).

## What we learned

- **An API key has to clear three gates.** It must belong to a workspace
  (not Default), its organization needs credits, and the monthly spend
  limit must be above what's used. Each gate fails with its own message; a
  revoked or mistyped key fails with `401 invalid x-api-key`. Seven keys
  were tried; we checked each by prefix and length only, never printing it.
- **Don't judge a key by its prefix.** We called `sk-ant-usr…` keys invalid;
  the next one with that prefix worked. Only the API's answer says.
- **The current Claude models refuse `temperature`.** `anthropic()` throws
  before sending it, and asks for an effort (`low`, `medium`, `high`)
  instead. Temperature still works on OpenAI.
- **Merge, cleanup and Linear are separate steps.** A chained command kept
  going after CI failed: it deleted the branch, which closed PR #61, and
  marked WB-28 done. The PR was reopened and merged after a green rerun.
  Cleanup now runs only after the PR reads `MERGED`.
- **The first database test can time out on a cold CI runner.** It opens
  the embedded Postgres within its 5 s limit; it passed on the rerun.

## Open

- **OpenAI was never called live.** `OPENAI_API_KEY` is not set, so the
  OpenAI live tests are skipped; recorded streams cover it.
- **The flaky health test** (`/api/health with a real database`) still has
  a 5 s limit on CI.
