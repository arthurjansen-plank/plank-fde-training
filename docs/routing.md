# Routing models by task

How WorkBot chooses a model for each call, what happens when one fails, and the numbers behind the choice (D18).
Measured on 2026-12-22 with `npm run routes -- --runs 2`.

## The 2 providers

|                             | Anthropic                                                                                                  | OpenAI                                                                               |
| --------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Sizes (`MODEL_SIZES`)       | small `claude-haiku-5-5`, large `claude-sonnet-5-5`                                                        | small `gpt-5.4-nano`, large `gpt-5.4`                                                |
| Price in / out, per million | $0.10 / $0.50 and $2.00 / $10.00                                                                           | $0.20 / $1.25 and $2.50 / $15.00                                                     |
| Signing in                  | `ANTHROPIC_API_KEY`, or `ant auth login` on a laptop                                                       | `OPENAI_API_KEY` only                                                                |
| Prompt cache                | Only up to a `cacheControl` mark; writing costs 1.25 times the input price                                 | Automatic; no writes reported                                                        |
| Reasoning in the history    | Thinking blocks are signed against the system prompt: a changed prompt gets a 400 (`withoutPastReasoning`) | Reasoning items can't be handed to another agent: a 400 (`withoutReasoning`, Day 23) |
| A long reply                | Streams its headers at once                                                                                | Needs an output cap, or a long call never sends its headers (Day 23)                 |
| Key in this project         | Yes (and sign-in)                                                                                          | Not set: its rows read "no key"                                                      |

## The layer, and what leaks through it

Every call site names a task: `modelFor("triage")` (`src/lib/routing.ts`). The routing table, resolved from the
product's defaults, the customer's file and `ROUTES` (`config.settings.routes`, `docs/config.md`), gives the task's
routes in order, a provider and a size each. `chain` (`src/lib/fallback.ts`) tries them in that order, and
`traced` (`src/lib/tracing.ts`) records every call, failed ones included. The AI SDK gives both providers one
interface, so a call site never names a provider.

What still leaks through:

- **The cache mark.** It is written as an `anthropic` provider option. OpenAI ignores it and caches on its own.
- **Reasoning in a history.** Each provider needs its own filter before a history goes back to a model.
- **Prices.** A cost is read from the model that answered (`pricedId`), not the one asked, so a fallback is priced
  right. An id that no list holds has no price: `costOf` returns nothing, and an agent refuses to start.
- **Errors.** A provider's error message can quote the request. The traces keep its name and status only, except a
  simulated outage's reason, which names nothing but the model.

## What a person sees when it fails

| What fails                                          | What the person sees                                                                                         |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| The first model of a task (an outage, a 429, a 5xx) | Nothing: the next route answers, a second or two later. `/admin/traces` shows the failed call, then the next |
| Every model of the chat                             | "WorkBot cannot reach its model right now. Try again in a minute." and a Retry button; the question stays    |
| A model with a bad request (400) or a bad key (401) | The same failure at once, with no fallback: the next model would refuse it too                               |
| The summary of a long chat                          | Nothing: the reply goes on with the newest messages only                                                     |
| Learning a memory                                   | Nothing: the reply is already sent, and an empty turn is never sent to the memory                            |
| Every model, on a dashboard                         | "The page could not be generated", and the form to try again                                                 |
| Every model, on a message to `/api/intake`          | 502: "WorkBot could not triage this message. Try again, or file it on /requests/new."                        |
| Every model, in the document workflow               | 3 retries from the failed step, then the inbox row is marked failed, with the reason                         |

Rehearse any of these with `OUTAGE` (a model id or a provider) on a dev server: see the README.

## The measurements

`npm run routes -- --runs 2`: 371 calls, $1.04 in all, the judge included. The score is the mean of the 2 runs (0
to 1) and ± their spread. The cost per case and the p95 come from the traces (tenant `routes`).

| Task    | Route           | Model             | Score |    ± |  $/case |   p95 |
| ------- | --------------- | ----------------- | ----: | ---: | ------: | ----: |
| chat    | anthropic/small | claude-haiku-5-5  |  0.98 | 0.02 | $0.0012 | 2.6 s |
| chat    | anthropic/large | claude-sonnet-5-5 |  1.00 | 0.00 | $0.0199 | 2.9 s |
| triage  | anthropic/small | claude-haiku-5-5  |  0.77 | 0.02 | $0.0001 | 1.4 s |
| triage  | anthropic/large | claude-sonnet-5-5 |  0.94 | 0.02 | $0.0028 | 2.0 s |
| extract | anthropic/small | claude-haiku-5-5  |  0.97 | 0.00 | $0.0007 | 3.7 s |
| extract | anthropic/large | claude-sonnet-5-5 |  0.97 | 0.00 | $0.0120 | 3.8 s |

The 6 OpenAI rows read "no key".

## The routing table

| Task      | Routes, in order | Why                                                                                                                                                                                                                                            |
| --------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| chat      | small, large     | Haiku scored 0.98 against Sonnet's 1.00, within one spread, at a seventeenth of the cost. Sonnet stays behind it for an outage.                                                                                                                |
| triage    | **large**, small | Haiku put 23% of the points wrong (team or priority), Sonnet 6%, and the gap is 8 times the spread. A wrongly routed request costs a person far more than $0.0028.                                                                             |
| extract   | small, large     | Both read 97% of the fields right, so Sonnet adds only cost: 17 times as much.                                                                                                                                                                 |
| generate  | large, small     | Not measured: a page's layout is writing, where Haiku is weaker (D15).                                                                                                                                                                         |
| research  | small, large     | One agent on Haiku scored 0.98 on the 13 golden answer cases, the delegation (Sonnet with 2 Haiku specialists) 1.00: under the 0.04 noise, at $0.0023 a question against $0.0302 (`e15ccc3`, D20).                                             |
| summarize | small, large     | Not measured: a summary that misses something only shortens the context, and a failed one is skipped.                                                                                                                                          |
| read      | small, large     | Not measured: the specialists read and quote documents, which extraction shows Haiku does as well.                                                                                                                                             |
| judge     | **large**        | A model doesn't grade its own replies, and the chat runs on Haiku. No fallback, so every score stays comparable: a run fails rather than change judge (D19). Sonnet grades its own replies on the chat's large row, which may lift that score. |

## What an OpenAI key would change

With `OPENAI_API_KEY` set, `npm run routes` fills the 6 OpenAI rows. A task where GPT matches Claude's score could
then put an OpenAI route behind Claude's. A provider-wide outage would then reach another provider, not just
another size of the same one. Until there is a key, every fallback stays with Anthropic, so an Anthropic outage
reaches the person as the messages above.
