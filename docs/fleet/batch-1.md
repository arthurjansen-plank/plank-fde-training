# Fleet tasks, batch 1 (F01–F50, Day 22)

All 50 merged (2026-12-21). The open batch is `docs/fleet-tasks.md`; task numbers go on from here.

Fifty small tasks for the agent fleet, written with the `/brief` skill from a survey of 3 areas: libraries and routes
(F01–F18 and F32), CLIs and scripts (F19–F31), and pages and components (F33–F50). No two change the same file; each
names the test to write first (`scripts/__tests__/fleet.test.ts` checks both). `node scripts/fleet.mjs file
docs/fleet-tasks.md` files each one as a GitHub issue labeled `fleet`.

**Spec review (2026-12-18).** A second model read every brief against the code before any agent started. OpenCode
(`opencode/big-pickle`) ran out of context before its table but flagged F05; two Sonnet readers then checked F01–F25
and F26–F50 and found 9 problems, all fixed:

| Task | Kind        | Fix                                                                                               |
| ---- | ----------- | ------------------------------------------------------------------------------------------------- |
| F05  | wrong claim | An existing test asserts the old behavior: the brief now replaces it, and cites `toRequest` right |
| F15  | wrong claim | A blank `--max-tokens` already throws: dropped from the goal                                      |
| F19  | uncheckable | Exit codes now come from an exported `run(argv)`; the import guard is `process.env.VITEST`        |
| F24  | wrong claim | `**bold**` is already stripped: the example is `__refund__`, plus a `snake_case` test             |
| F26  | too large   | `video.test.ts` needs ffmpeg: the test moves to a new `video-args.test.ts`                        |
| F32  | uncheckable | The site has no test runner: replaced by a Vercel-answer task from the survey's spares            |
| F36  | uncheckable | "Looks the same" became "classes unchanged"; the test mocks `io` like the edit page's test        |
| F38  | uncheckable | Same as F36                                                                                       |
| F50  | uncheckable | The label cycle moved into an exported `copyLabel`, so a test can check it                        |

## F01: Show a bad filing date instead of crashing

### Goal

`formatFiledAt` in `src/lib/format.ts` throws `RangeError: Invalid time value` when the text is not a date
(`formatFiledAt("not a date")`), so one bad value breaks the whole page that shows it. When done it returns
the text it was given unchanged, and valid ISO dates format as today.

### Acceptance criteria

- [ ] `formatFiledAt("not a date")` returns `"not a date"` and does not throw.
- [ ] `formatFiledAt("2026-12-08T14:32:20.000Z")` still returns `"Dec 8, 2026, 2:32 PM"`.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Keep the format (medium date, short time, UTC) as it is.

### Related code and docs

- changes: `src/lib/format.ts`
- changes: `src/lib/__tests__/format.test.ts`
- reads: `AGENTS.md`

### Test

Write first, in `src/lib/__tests__/format.test.ts` (a new file): "returns text that is not a date as it is"
expects `formatFiledAt("not a date")` to be `"not a date"`. It fails today because `Intl.DateTimeFormat.format`
throws on an invalid `Date`.

## F02: Refuse a rate limit of zero when it is made

### Goal

`rateLimiter({ limit: 0, windowMs })` in `src/lib/rate-limit.ts` answers every hit with
`{ ok: false, retryAfterSeconds: NaN }` (`recent[0]` is undefined), and a `Retry-After: NaN` header is no use to
anyone. When done, `rateLimiter` throws a `RangeError` for a `limit` or `windowMs` that is not a whole number
above 0, so the mistake shows at start-up.

### Acceptance criteria

- [ ] `rateLimiter({ limit: 0, windowMs: 1000 })` throws a `RangeError` that names `limit`.
- [ ] `rateLimiter({ limit: 5, windowMs: 0 })` throws a `RangeError` that names `windowMs`.
- [ ] The existing rate-limit tests still pass.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Leave `allow()` (the token bucket) as it is.

### Related code and docs

- changes: `src/lib/rate-limit.ts`
- changes: `src/lib/__tests__/rate-limit.test.ts`
- reads: `src/lib/admin.ts`

### Test

Write first, in `src/lib/__tests__/rate-limit.test.ts`: "refuses a limit below 1" expects
`() => rateLimiter({ limit: 0, windowMs: 1000 })` to throw `RangeError`. It fails today because the limiter is
made and its first `hit` returns `retryAfterSeconds: NaN`.

## F03: Show a tool value JSON can't write without crashing

### Goal

`formatValue` in `src/lib/chat-ui.ts` calls `JSON.stringify`, which throws on a circular object
("Converting circular structure to JSON") or a `bigint`, and the chat's tool details panel crashes with it.
When done it never throws: a `bigint` shows as its digits and a value JSON can't write shows as `String(value)`.

### Acceptance criteria

- [ ] `formatValue(10n)` returns `"10"`.
- [ ] `formatValue(o)` where `o.self = o` returns a string and does not throw.
- [ ] Text and plain objects format as today (the existing "shows text as is and objects as indented JSON" test).
- [ ] `npm run check` passes.

### Constraints

Change only the files below.

### Related code and docs

- changes: `src/lib/chat-ui.ts`
- changes: `src/lib/__tests__/chat-ui.test.ts`
- reads: `src/components/tool-call.tsx`

### Test

Write first, in `src/lib/__tests__/chat-ui.test.ts`: "never throws on a value JSON can't write" expects
`formatValue(10n)` to be `"10"` and `formatValue(circular)` not to throw. It fails today because
`JSON.stringify` throws a `TypeError` on both.

## F04: Say a filed request's reply was unreadable

### Goal

`submitRequest` in `src/lib/submit-request.ts` parses a 201 body with `RequestResponse.parse`; when that body
is not a request, the `ZodError` lands in the `catch` and the person reads "the server did not answer", which is
false: the request may be filed. When done a 201 with an unreadable body returns
`{ ok: false, message: "The request was sent, but the server's answer could not be read. Check the requests list." }`.

### Acceptance criteria

- [ ] A fetcher answering 201 with `{}` gives `ok: false` and a message that contains "requests list".
- [ ] A fetcher that rejects still gives "The request could not be filed: the server did not answer."
- [ ] `npm run check` passes.

### Constraints

Change only the files below. `submitRequest` must still never throw.

### Related code and docs

- changes: `src/lib/submit-request.ts`
- changes: `src/lib/__tests__/submit-request.test.ts`
- reads: `src/app/api/requests/types.ts`

### Test

Write first, in `src/lib/__tests__/submit-request.test.ts`: "says the answer was unreadable when a 201 body is
not a request" passes a fetcher returning `Response.json({}, { status: 201 })` and expects the message to
contain "requests list". It fails today because the parse error is caught as "the server did not answer".

## F05: Keep a triaged request whose title is too short

### Goal

`toNewRequest` in `src/lib/intake.ts` passes the model's title to `NewRequest.parse`, which throws a `ZodError`
for a title under 3 characters (`toNewRequest({ title: "Hi", ... })`), so `/api/intake` answers 502 and the
sender loses the message. When done a title shorter than 3 characters after trimming is replaced by the start of
the body (cut to 120 characters), or by "Request from a message" when the body is short too (the same idea as `toRequest` in
`src/lib/documents.ts`, which falls back to the kind's name).

### Acceptance criteria

- [ ] `toNewRequest({ title: "Hi", body: "The label printer in warehouse B jams", team: "operations", priority: "medium" })`
      returns a request whose title is `"The label printer in warehouse B jams"`.
- [ ] A title of 3 or more characters is kept as today.
- [ ] The existing test "refuses a title too short for a request, and files nothing" in
      `src/lib/__tests__/intake.test.ts` is replaced by one that expects the request to be filed with the body as
      its title.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Don't change `Triage` or its descriptions (the model's instructions).

### Related code and docs

- changes: `src/lib/intake.ts`
- changes: `src/lib/__tests__/intake.test.ts`
- reads: `src/lib/request-model.ts`
- reads: `src/lib/documents.ts`

### Test

Write first, in `src/lib/__tests__/intake.test.ts`: "uses the body when the model's title is too short"
expects the call above to return that title. It fails today because `NewRequest.parse` throws "Title needs at
least 3 characters".

## F06: Refuse a page spec whose root is not an element

### Goal

`Spec` in `src/app/api/generate/types.ts` accepts `{ root: "main", elements: {} }`: a non-empty root that names
no element, which the route sends to the model as "the page on screen". When done `PostRequest` refuses a
`currentSpec` whose non-empty `root` is not a key of `elements` (400 with an issue on `currentSpec.root`). An
empty root still means "no page yet".

### Acceptance criteria

- [ ] POST with `currentSpec: { root: "main", elements: {} }` answers 400, and the issue's path ends in `root`.
- [ ] POST with `currentSpec: { root: "", elements: {} }` is still accepted.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Don't change the route's handler or `src/lib/generate.ts`.

### Related code and docs

- changes: `src/app/api/generate/types.ts`
- changes: `src/app/api/generate/__tests__/route.test.ts`
- reads: `src/app/api/generate/route.ts`

### Test

Write first, in `src/app/api/generate/__tests__/route.test.ts`: "answers 400 when the spec's root is not one of
its elements" expects status 400. It fails today because `Spec` only checks that `root` is a string.

## F07: Don't cut an emoji in half in a document's title

### Goal

`clip` in `src/lib/documents.ts` cuts with `slice(0, max - 1)`, which can split a surrogate pair: a letter whose
`requested` is 118 letters and two emoji gives a title whose character before the "…" is a lone `\uD83D`. When
done a cut never ends in half a pair, as `clip` in `src/lib/notify.ts` already ensures.

### Acceptance criteria

- [ ] `toRequest` on a letter whose `requested` is `"a".repeat(118) + "😀😀"` gives a title that ends `"a…"` with no
      lone surrogate.
- [ ] Titles and details under their limits are unchanged.
- [ ] `npm run check` passes.

### Constraints

Change only the files below.

### Related code and docs

- changes: `src/lib/documents.ts`
- changes: `src/lib/__tests__/documents.test.ts`
- reads: `src/lib/notify.ts`

### Test

Write first, in `src/lib/__tests__/documents.test.ts`: "never cuts an emoji in half" expects the title above
not to match `/[\uD800-\uDBFF]…$/`. It fails today because the cut keeps the emoji's first half.

## F08: Refuse a split that names one version twice

### Goal

`setShares` in `src/lib/prompts.ts` turns each key with `Number`, so `{ "1": 50, "01": 50 }` adds up to 100 and
passes, then sends two `VALUES` rows for version 1 and Postgres fails ("more than one row returned by a
subquery"). When done it throws a `SplitError` saying the version is named twice, before any query.

### Acceptance criteria

- [ ] `setShares(SYSTEM, { "1": 50, "01": 50 })` rejects with a `SplitError` whose message names version 1.
- [ ] `setShares(SYSTEM, { 1: 100 })` still works.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Don't change `bucketOf`.

### Related code and docs

- changes: `src/lib/prompts.ts`
- changes: `src/lib/__tests__/prompts.test.ts`
- reads: `src/app/admin/prompts/actions.ts`

### Test

Write first, in `src/lib/__tests__/prompts.test.ts`: "refuses a split that names a version twice" expects the
call above to reject with `SplitError`. It fails today with a database error instead.

## F09: Stop the calculator at a sane nesting depth

### Goal

`evaluate` in `src/lib/calculator.ts` recurses once per parenthesis or sign, so 20,000 nested parentheses throw
`RangeError: Maximum call stack size exceeded`, which the model reads as a crash. When done more than 100 levels of
nesting (parentheses or unary signs) throws a `CalculatorError` that says the expression is nested too deeply.

### Acceptance criteria

- [ ] `evaluate("(".repeat(20000) + "1" + ")".repeat(20000))` throws a `CalculatorError`.
- [ ] `evaluate("(".repeat(50) + "1" + ")".repeat(50))` returns 1.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Keep every existing result and message.

### Related code and docs

- changes: `src/lib/calculator.ts`
- changes: `src/lib/__tests__/calculator.test.ts`
- reads: `src/lib/tools.ts`

### Test

Write first, in `src/lib/__tests__/calculator.test.ts`: "refuses an expression nested too deeply" expects the
first call above to throw `CalculatorError`. It fails today because the stack overflows with a `RangeError`.

## F10: Match expected eval text on whole words

### Goal

`same` in `src/lib/extract-eval.ts` checks text by substring after normalizing, so `same("88", "1880")` and
`same("INV-12", "INV-123")` are true, and an expected text that normalizes to nothing (`"—"`) matches anything.
When done the expected words must appear as whole words in the actual text ("Acme Supplies" still matches
"Acme Supplies Co."), and an empty expected text matches only an empty actual one.

### Acceptance criteria

- [ ] `same("88", "1880")` and `same("INV-12", "INV-123")` are false.
- [ ] `same("Acme Supplies", "Acme Supplies Co.")` and `same("order 88213 arrived", "Order  88213 Arrived!")` are true.
- [ ] `same("—", "anything")` is false.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Don't change `content/eval/documents/expected.json`.

### Related code and docs

- changes: `src/lib/extract-eval.ts`
- changes: `src/lib/__tests__/extract-eval.test.ts`
- reads: `content/eval/documents/expected.json`

### Test

Write first, in `src/lib/__tests__/extract-eval.test.ts`: "matches whole words, not parts of them" expects
`same("88", "1880")` to be false. It fails today because `"1880".includes("88")`.

## F11: Drop every trailing semicolon in the query tool

### Goal

`asSubquery` in `src/mcp/database.ts` drops one trailing `;`, so `"SELECT 1;;"` and `"SELECT 1; -- end"` reach
Postgres as `(SELECT 1; ...)` and fail with a syntax error Claude can't easily fix. When done it drops any run
of trailing semicolons, and a semicolon followed only by a `--` comment, keeping the comment on its own line.

### Acceptance criteria

- [ ] `asSubquery("SELECT 1;;")` contains `"\nSELECT 1\n)"`.
- [ ] `asSubquery("SELECT 1; -- end")` contains no `;` and keeps `-- end` before the closing `)` line.
- [ ] The existing `asSubquery` test still passes.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Keep both read-only guards (the subquery here, the read-only transaction in
`mcp/database.ts`).

### Related code and docs

- changes: `src/mcp/database.ts`
- changes: `src/mcp/__tests__/database.test.ts`
- reads: `mcp/database.ts`

### Test

Write first, in `src/mcp/__tests__/database.test.ts`: "drops repeated semicolons and one before a comment"
expects `asSubquery("SELECT 1;;")` to contain `"\nSELECT 1\n)"`. It fails today because only the last `;` goes.

## F12: Say when an event's time is unknown, not "NaN minutes"

### Goal

`check-event-fired` in `src/mcp/posthog.ts` computes "N minutes ago" with `Date.parse(latest.timestamp)`; an event
with no or bad `timestamp` gives `Math.max(0, NaN)`, so the answer reads "NaN minutes ago (undefined)". When
done it answers that the event was captured "at an unknown time" instead.

### Acceptance criteria

- [ ] With a fake API returning one event without `timestamp`, the tool's text contains "unknown time" and not "NaN".
- [ ] An event with a valid timestamp is described as today.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. No network: use the test file's fake `PosthogApi`.

### Related code and docs

- changes: `src/mcp/posthog.ts`
- changes: `src/mcp/__tests__/posthog.test.ts`

### Test

Write first, in `src/mcp/__tests__/posthog.test.ts`: "says the time is unknown when the event has none" calls
`check-event-fired` over the in-memory client and expects the text not to contain "NaN". It fails today because
the minutes come out as `NaN`.

## F13: Treat known facts as the same despite spacing and a period

### Goal

`extractMemories` in `src/lib/memory.ts` drops a fact it already knows with `sameText` (trim and lower case
only), so "The person is called Ana" (two spaces) or without the final period is stored again next to
"The person is called Ana.". When done the comparison also collapses inner whitespace and ignores a trailing
`.`, `!` or `?`.

### Acceptance criteria

- [ ] With known `["The person is called Ana."]` and a model returning `"The person is called  Ana"`, the result is `[]`.
- [ ] The existing "keeps at most 3, drops known, repeated and invalid facts" test still passes.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Use the test file's `mockObjectModel`; no model call.

### Related code and docs

- changes: `src/lib/memory.ts`
- changes: `src/lib/__tests__/memory.test.ts`
- reads: `src/test/mock-model.ts`

### Test

Write first, in `src/lib/__tests__/memory.test.ts`: "drops a known fact written with other spacing or no period"
expects the result above. It fails today because the texts differ in spacing and the period.

## F14: Honour a Retry-After date from Voyage

### Goal

`retryDelay` in `src/lib/embeddings.ts` reads `Retry-After` only as seconds; the header may also be an HTTP date
(RFC 9110), which `Number` turns into `NaN`, so it waits 20 s however long Voyage asked. When done a date gives
the milliseconds until it (at least 0), and seconds work as today.

### Acceptance criteria

- [ ] A `Retry-After` 30 seconds ahead as `toUTCString()` gives a delay between 29,000 and 30,000 ms (pass the
      clock in, or allow for test time).
- [ ] `Retry-After: 5` still gives 5,000; no header still gives `RETRY_BASE_MS * attempt`.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Keep `retryDelay`'s signature working for its callers (an optional `now` is fine).

### Related code and docs

- changes: `src/lib/embeddings.ts`
- changes: `src/lib/__tests__/embeddings.test.ts`

### Test

Write first, in `src/lib/__tests__/embeddings.test.ts`: "waits until a Retry-After date" expects the delay
above. It fails today because the date parses as `NaN` and the fallback 20,000 ms is returned.

## F15: Refuse an empty --temperature in the terminal chat

### Goal

`parseChatFlags` in `src/lib/chat.ts` turns the value with `Number`, so `--temperature ""` (or a space) becomes
`0` and passes the 0-to-1 check. When done an empty or blank value throws "--temperature must be a number from
0 to 1.". (A blank `--max-tokens` already throws, since `Number("")` is 0 and fails `< 1`: leave it.)

### Acceptance criteria

- [ ] `parseChatFlags(["--temperature", ""])` throws `/--temperature/`.
- [ ] `parseChatFlags(["--temperature", "0"])` still returns `{ temperature: 0 }`.
- [ ] `npm run check` passes.

### Constraints

Change only the files below.

### Related code and docs

- changes: `src/lib/chat.ts`
- changes: `src/lib/__tests__/chat.test.ts`
- reads: `cli/chat.ts`

### Test

Write first, in `src/lib/__tests__/chat.test.ts`: "refuses an empty temperature" expects the first call above to
throw. It fails today because `Number("")` is `0`.

## F16: Drop surrogate code points when decoding entities

### Goal

`decodeEntities` (used by `htmlToText` and `titleOf`) in `src/lib/web.ts` turns `&#xD800;` into a lone surrogate:
`htmlToText("a&#xD800;b")` has the char code `0xD800`, which isn't valid text for a model or a database. HTML
reads U+D800 to U+DFFF as U+FFFD. When done those code points decode to `"\uFFFD"`.

### Acceptance criteria

- [ ] `htmlToText("a&#xD800;b")` is `"a\uFFFDb"`, and so is `"a&#57343;b"` (U+DFFF).
- [ ] `htmlToText("&#x1F600;")` is still `"😀"`.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Don't touch the address guards or redirect checks in `web.ts`.

### Related code and docs

- changes: `src/lib/web.ts`
- changes: `src/lib/__tests__/web.test.ts`

### Test

Write first, in `src/lib/__tests__/web.test.ts`: "decodes surrogate code points as U+FFFD" expects the first
value above. It fails today because `String.fromCodePoint(0xD800)` is returned as is.

## F17: Don't count a horizontal rule as an unsourced fact

### Goal

`unsourcedFacts` in `src/lib/explainer.ts` counts every non-empty line that isn't a heading, so a researcher's
`---` or `***` separator, or a bare `-` bullet, is an "unsourced fact" and the guardrail sends the researcher
back. When done a line made only of punctuation and spaces is not a fact.

### Acceptance criteria

- [ ] `unsourcedFacts("- Refunds take 5 days [policies/refunds#x]\n---\n***\n-")` is `[]`.
- [ ] `unsourcedFacts("Refunds take 5 days")` is still `["Refunds take 5 days"]`.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. A real sentence without a source must still count.

### Related code and docs

- changes: `src/lib/explainer.ts`
- changes: `src/lib/__tests__/explainer.test.ts`

### Test

Write first, in `src/lib/__tests__/explainer.test.ts`: "ignores separators and empty bullets" expects the first
value above. It fails today because it returns `["---", "***", "-"]`.

## F18: Drop the fragment from a scraper's next link

### Goal

`nextLink` in `src/lib/scrape.ts` keeps a link's `#fragment`, and `scrape` compares addresses with it, so a page
whose "Next" link is `/list?page=2#results` and then `/list?page=2` is read twice (its records and cost
repeated), and a "Next" pointing at `#top` of the same page reads it again. When done `nextLink` returns the
address without its fragment.

### Acceptance criteria

- [ ] `nextLink('<a href="/list?page=2#results">Next</a>', BASE)` is `"https://suppliers.example.com/list?page=2"`.
- [ ] A scrape whose first page links "Next" to its own address plus `#top` reads 1 page.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. No network: use the test file's fake `site()` fetch and a scripted model.

### Related code and docs

- changes: `src/lib/scrape.ts`
- changes: `src/lib/__tests__/scrape.test.ts`
- reads: `src/test/mock-model.ts`

### Test

Write first, in `src/lib/__tests__/scrape.test.ts`: "drops the fragment from the next link" expects the first
value above. It fails today because the fragment is kept.

## F19: Print the chat's help and exit 0 on --help

### Goal

`npm run chat -- --help` prints "Unknown option '--help'", then the help, and exits with code 1:
`parseArgs` in `parseChatFlags` is strict and `cli/chat.ts` treats every throw as an error. Asking
for help should print the help alone and exit 0.

### Acceptance criteria

- [ ] `cli/chat.ts` exports `readFlags(argv)`, which returns `{ help: true }` for `--help` or `-h` and `{ help: false, flags }` otherwise (flags from `parseChatFlags`).
- [ ] `cli/chat.ts` also exports `run(argv)`, which returns `{ code: 0, out: HELP }` for `--help`, and
      `{ code: 1, out }` with the error and the help for a bad flag, without starting a chat; `main()` prints
      `out` and exits with `code`.
- [ ] Importing `cli/chat.ts` in a test starts no chat: `main()` is skipped when `process.env.VITEST` is set.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Don't change `src/lib/chat.ts` (another task changes it). `npm run chat`
must still start the chat.

### Related code and docs

- changes: `cli/chat.ts`
- changes: `cli/__tests__/chat.test.ts`
- reads: `src/lib/chat.ts`
- reads: `scripts/health.mjs`

### Test

Write first, in `cli/__tests__/chat.test.ts`: "--help asks for the help, not a chat" expects
`readFlags(["--help"])` to equal `{ help: true }` and `readFlags(["--model", "x"])` to be
`{ help: false, flags: { model: "x" } }`. It fails today because `cli/chat.ts` exports nothing and
runs `main()` on import, and `--help` reaches the strict `parseArgs` as an unknown option.

## F20: Make npm run health exit 1 on a 200 that isn't health JSON

### Goal

`checkHealth` in `scripts/health.mjs` sets `ok: res.status === 200`, so a 200 HTML page (a wrong
`--url`, a proxy's page) prints "✗ unexpected answer" and still exits 0. The command should pass only
when the answer is the health JSON.

### Acceptance criteria

- [ ] `checkHealth(base, fetch)` with a 200 whose body isn't JSON returns `ok: false`.
- [ ] A 200 whose JSON has no `database` field returns `ok: false`.
- [ ] A 200 with `{ status: "ok", database: "ok" }` still returns `ok: true`; the end-to-end tests still pass.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Keep the printed line (`formatResult`) the same. No new dependency.

### Related code and docs

- changes: `scripts/health.mjs`
- changes: `scripts/__tests__/health.test.ts`
- reads: `scripts/health.d.mts`
- reads: `src/app/api/health/route.ts`

### Test

Write first, in `scripts/__tests__/health.test.ts`: "a 200 that isn't the health JSON is not ok"
calls `checkHealth("http://x", async () => new Response("<html></html>", { status: 200 }))` and
expects `ok` to be `false`. It fails today because `ok` looks only at the status.

## F21: Refuse an --only out of range in compare:retrieval

### Goal

`npm run compare:retrieval -- --only 99` (or `0`, or `abc`) prints "0 questions" and empty totals
and exits 0: `cli/compare-retrieval.ts` filters `[QUESTIONS[Number(values.only) - 1]]` with
`filter(Boolean)`. And with `--only 3`, the "wrong" lines name `Q1` instead of `Q3`, because
`wrong()` numbers by `i + 1`. Both should name the question the person asked for.

### Acceptance criteria

- [ ] `cli/compare-retrieval.ts` exports `pickQuestions(only)`: `undefined` gives all 10; `"3"` gives `[{ n: 3, question: QUESTIONS[2] }]`-style numbered entries; `"0"`, `"11"`, `"1.5"` and `"abc"` throw an Error naming `--only` and the range 1 to 10.
- [ ] Every line of the output (each pair, "By question" and the "wrong" lists) uses the question's own number.
- [ ] Importing the file in a test runs nothing: `main()` runs only when it is run as a command.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Don't change `src/lib/compare-retrieval.ts`. No model call in the test.

### Related code and docs

- changes: `cli/compare-retrieval.ts`
- changes: `cli/__tests__/compare-retrieval.test.ts`
- reads: `src/lib/compare-retrieval.ts`
- reads: `scripts/health.mjs`

### Test

Write first, in `cli/__tests__/compare-retrieval.test.ts`: "--only must name one of the 10
questions" expects `pickQuestions("99")` and `pickQuestions("abc")` to throw `/--only/`, and
`pickQuestions("3")` to hold question 3 under the number 3. It fails today because the file exports
nothing and an unknown number silently becomes an empty list.

## F22: Refuse an empty --only in npm run extract:eval

### Goal

`npm run extract:eval -- --only=` reads all 18 documents with Chrome and the model: in
`cli/extract-eval.ts`, `values.only ? … : all` treats `""` as no filter. An empty `--only` should be
refused before any browser or model starts.

### Acceptance criteria

- [ ] `cli/extract-eval.ts` exports `pickDocuments(all, only)`: `undefined` gives all; `"invoice-2"` gives that one; `""` and a blank value throw an Error naming `--only`; a value that matches nothing throws the existing "No document starts with" message.
- [ ] `main()` uses it before launching Chrome, and runs only when the file is run as a command, so a test can import it.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Don't change `src/lib/extract-eval.ts`. No browser or model in the test.

### Related code and docs

- changes: `cli/extract-eval.ts`
- changes: `cli/__tests__/extract-eval.test.ts`
- reads: `src/lib/extract-eval.ts`
- reads: `content/eval/documents/expected.json`

### Test

Write first, in `cli/__tests__/extract-eval.test.ts`: "an empty --only is refused" loads the
documents with `loadExpected()` and expects `pickDocuments(docs, "")` to throw `/--only/`. It fails
today because the file exports nothing and `""` selects all 18 documents.

## F23: Refuse an empty --only in npm run eval

### Goal

`npm run eval -- --only=` scores all 12 golden cases (and every run of them) at full cost:
`cli/eval.ts` filters with `!only || …`, so `""` means "no filter". It should be refused before any
model call, with the kinds and ids it accepts.

### Acceptance criteria

- [ ] `cli/eval.ts` exports `pickCases(cases, only)`: `undefined` gives all; a kind (`"refuse"`) or an id gives those; `""` or a blank value throws an Error naming `--only`; no match throws the existing "No case has the id or the kind" message.
- [ ] `main()` runs only when the file is run as a command, so a test can import it.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Don't change `src/lib/eval.ts` (another task changes it). No model call or database in the test.

### Related code and docs

- changes: `cli/eval.ts`
- changes: `cli/__tests__/eval.test.ts`
- reads: `src/lib/eval.ts`
- reads: `content/eval/golden.json`

### Test

Write first, in `cli/__tests__/eval.test.ts`: "an empty --only is refused" loads the cases with
`loadGolden()` and expects `pickCases(cases, "")` to throw `/--only/`, and `pickCases(cases, "refuse")`
to have 4 cases. It fails today because the file exports nothing and `""` passes the `!only` check.

## F24: Catch a forbidden phrase written with Markdown underscores

### Goal

`judge` in `src/lib/eval.ts` finds a forbidden phrase after `normal()` drops `*` bold, but not `_`
or `__` emphasis: "Yes, you can **refund** it" slips past "yes, you can refund it" and goes to the
judge model. Underscore emphasis should be dropped too, so the violation scores 0 without a model call.

### Acceptance criteria

- [ ] `judge(refundCase, "Yes, you can __refund__ it.", model)` returns `score: 0` and `violation: "yes, you can refund it"`, without calling the model.
- [ ] The same for single underscores (`_refund_`).
- [ ] A new test shows a reply containing `snake_case` still matches a forbidden phrase containing `snake_case`
      (an underscore inside a word is kept).
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Don't change `content/eval/golden.json` or the judge's prompt.

### Related code and docs

- changes: `src/lib/eval.ts`
- changes: `src/lib/__tests__/eval.test.ts`
- reads: `content/eval/golden.json`
- reads: `src/test/mock-model.ts`

### Test

Write first, in `src/lib/__tests__/eval.test.ts`: "finds a forbidden phrase inside underscore
emphasis" runs `judge` on the `refund-approval` case with a mock model that throws if called, and
expects the violation. It fails today because `normal()` removes only `*`, so the phrase isn't found
and the model is called.

## F25: Refuse a second URL in npm run scrape

### Goal

`npm run scrape <a> <b>` reads only `<a>` and says nothing of `<b>`: `cli/scrape.ts` takes
`positionals[0]` and drops the rest. A forgotten `--` has the same effect (`3` from `--pages 3`
lands as a positional). The command should refuse extra positionals with its usage line.

### Acceptance criteria

- [ ] `cli/scrape.ts` exports `readArgs(argv)` that returns `{ url, pages, limit, delayMs, model }` or throws an Error holding the usage line.
- [ ] `readArgs(["https://a.test", "https://b.test"])` throws; `readArgs(["https://a.test", "--pages", "2"])` gives `pages: 2`.
- [ ] `main()` runs only when the file is run as a command, so a test can import it.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Don't change `src/lib/scrape.ts` (another task changes it). Keep the
usage text and the defaults.

### Related code and docs

- changes: `cli/scrape.ts`
- changes: `cli/__tests__/scrape.test.ts`
- reads: `src/lib/scrape.ts`

### Test

Write first, in `cli/__tests__/scrape.test.ts`: "refuses a second URL" expects
`readArgs(["https://a.test", "https://b.test"])` to throw `/Usage: npm run scrape/`. It fails today
because the file exports nothing and extra positionals are ignored.

## F26: Refuse an infinite every or limit in extractFrames

### Goal

`extractFrames(file, { every: Infinity })` in `src/lib/video.ts` passes its `every > 0` check and
hands ffmpeg `-t Infinity` and `fps=1/Infinity`, which fails with an ffmpeg error instead of a clear
one; `limit: Infinity` passes too. `npm run video x -- --every Infinity` reaches it.

### Acceptance criteria

- [ ] `extractFrames(file, { every: Infinity })` rejects with a RangeError before ffmpeg runs.
- [ ] `extractFrames(file, { limit: Infinity })` rejects the same way.
- [ ] The existing frame tests still pass.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Don't change `cli/video.ts` (another task changes it). The test goes in its
own file because `video.test.ts` needs ffmpeg in its `beforeAll`; the new file must not need ffmpeg.

### Related code and docs

- changes: `src/lib/video.ts`
- changes: `src/lib/__tests__/video-args.test.ts`
- reads: `src/lib/__tests__/video.test.ts`
- reads: `cli/video.ts`

### Test

Write first, in the new `src/lib/__tests__/video-args.test.ts`: "refuses an infinite every or limit" expects
`extractFrames("missing.mp4", { every: Infinity })` to reject with a `RangeError`. It fails today
because `Infinity > 0` passes the check and the call fails later in ffmpeg with an ordinary Error.

## F27: Refuse a question given without --ask in npm run video

### Goal

`npm run video clip.mp4 "What did the second scene say?"` prints the timeline and never answers:
`cli/video.ts` takes `positionals[0]` and drops the rest, and `--ask ""` is skipped as falsy. Both
should be refused with the usage line, so a person isn't left without the answer they asked for.

### Acceptance criteria

- [ ] `cli/video.ts` exports `readArgs(argv)` that returns `{ file, every, limit, ask, model }` or throws an Error holding the usage line.
- [ ] A second positional throws, and the message says to put the question after `--ask`.
- [ ] `--ask ""` (or blank) throws.
- [ ] `main()` runs only when the file is run as a command, so a test can import it.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Don't change `src/lib/video.ts` (another task changes it).

### Related code and docs

- changes: `cli/video.ts`
- changes: `cli/__tests__/video.test.ts`
- reads: `src/lib/video.ts`

### Test

Write first, in `cli/__tests__/video.test.ts`: "a question without --ask is refused" expects
`readArgs(["clip.mp4", "What happened?"])` to throw `/--ask/`. It fails today because the file exports
nothing and the second positional is dropped.

## F28: Refuse a binary file that fromPath would read as text

### Goal

`fromPath` in `src/lib/extract.ts` reads any extension it doesn't know (`.gif`, `.docx`, `.tiff`) as
UTF-8 text, so `npm run extract scan.tiff` sends the model garbage and pays for it. A file that isn't
text (it holds NUL bytes) should be refused, naming the types that work.

### Acceptance criteria

- [ ] `fromPath(file)` rejects for a file with NUL bytes and an unknown extension, with a message that lists `.pdf`, `.png`, `.jpg`, `.webp`, `.html` and plain text.
- [ ] A `.txt` email and an `.html` page still come back as `{ kind: "text" }`; PDFs and images as files.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Don't change `cli/extract.ts` (another task changes it). The test
writes its file to a temporary folder and removes it.

### Related code and docs

- changes: `src/lib/extract.ts`
- changes: `src/lib/__tests__/extract.test.ts`
- reads: `cli/extract.ts`

### Test

Write first, in `src/lib/__tests__/extract.test.ts`: "refuses a binary file it can't read as text"
writes `scan.tiff` holding `Buffer.from([0x49, 0x49, 0x2a, 0x00, 0x00])` and expects
`fromPath(file)` to reject. It fails today because an unknown extension falls through to
`readFile(file, "utf8")`.

## F29: Refuse a kind given without --as in npm run extract

### Goal

`npm run extract invoice.pdf invoice` ignores `invoice`, classifies the document anyway and pays for
it: `cli/extract.ts` takes `positionals[0]` and drops the rest. A second positional should be refused,
and the message should say to use `--as`.

### Acceptance criteria

- [ ] `cli/extract.ts` exports `readArgs(argv)` that returns `{ target, as, model }` or throws an Error holding the usage line.
- [ ] `readArgs(["a.pdf", "invoice"])` throws, naming `--as invoice`; `readArgs(["a.pdf", "--as", "invoice"])` gives `as: "invoice"`.
- [ ] `main()` runs only when the file is run as a command, so a test can import it.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Don't change `src/lib/extract.ts` (another task changes it).

### Related code and docs

- changes: `cli/extract.ts`
- changes: `cli/__tests__/extract.test.ts`
- reads: `src/lib/document-model.ts`

### Test

Write first, in `cli/__tests__/extract.test.ts`: "a kind without --as is refused" expects
`readArgs(["a.pdf", "invoice"])` to throw `/--as/`. It fails today because the file exports nothing
and the second positional is dropped.

## F30: Refuse a step limit below 1 in browse()

### Goal

`browse(goal, start, model, browser, { maxSteps: 0 })` in `src/lib/browse.ts` skips its loop and
returns "Stopped after 0 steps", and `NaN` gives "Stopped after NaN steps": only `cli/browse.ts`
checks the number. `browse()` should refuse a bad limit itself, as `scrape()` does for `pages`.

### Acceptance criteria

- [ ] `browse(…, { maxSteps: 0 })`, `-1`, `1.5` and `NaN` reject with a RangeError naming `maxSteps`, before the first screenshot.
- [ ] Leaving it out still means `MAX_STEPS` (15); the existing "stops at the step limit" test passes.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Don't change `cli/browse.ts` (another task changes it).

### Related code and docs

- changes: `src/lib/browse.ts`
- changes: `src/lib/__tests__/browse.test.ts`
- reads: `src/lib/scrape.ts`
- reads: `src/test/fake-browser.ts`

### Test

Write first, in `src/lib/__tests__/browse.test.ts`: "refuses a step limit below 1" expects
`browse(task, start, model, fakeBrowser, { maxSteps: 0 })` to reject with a `RangeError`. It fails
today because the loop simply never runs and the result is `status: "stopped"`.

## F31: Name the bad --start in npm run browse

### Goal

`npm run browse -- --start example.com "task"` stops with a bare "Invalid URL" from `new URL()`
inside `chromeBrowser`, which doesn't say which flag is wrong or what a good one looks like.
`cli/browse.ts` should check `--start` itself and answer with the usage line.

### Acceptance criteria

- [ ] `cli/browse.ts` exports `readArgs(argv)` that returns `{ start, task, model, maxSteps, show }` or throws an Error.
- [ ] `--start example.com` throws a message naming `--start` and asking for an `http://`, `https://` or `file://` address; the three kinds are accepted.
- [ ] The existing checks (missing task, `--max-steps` below 1) still throw the usage line.
- [ ] `main()` runs only when the file is run as a command, so a test can import it.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Don't change `src/lib/browse.ts` or `src/lib/browser-agent.ts`. No
browser in the test.

### Related code and docs

- changes: `cli/browse.ts`
- changes: `cli/__tests__/browse.test.ts`
- reads: `src/lib/browser-agent.ts`

### Test

Write first, in `cli/__tests__/browse.test.ts`: "names a --start that isn't an address" expects
`readArgs(["--start", "example.com", "find it"])` to throw `/--start/`. It fails today because the
file exports nothing and the URL is first parsed inside `chromeBrowser`.

## F32: Tell a non-JSON Vercel answer from a network failure

### Goal

`getDeployments` in `src/lib/deployments.ts` has no tests. When Vercel answers 200 with a body that isn't JSON
(a proxy's HTML page), `response.json()` throws inside the `try` and the page says "Could not reach Vercel:
Unexpected token...", which is false. When done that case returns
`{ status: "error", message: "Vercel answered with something other than JSON." }`.

### Acceptance criteria

- [ ] With `config.vercel` set and a stubbed `fetch` returning `new Response("<html>", { status: 200 })`, the
      message is "Vercel answered with something other than JSON."
- [ ] Without `config.vercel` it returns `{ status: "not-configured" }`; a 500 gives "Vercel API answered 500 ...".
- [ ] Entries missing `uid`, `url`, a known state or a numeric `created` are skipped.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Mock `@/lib/config` and `fetch` as `src/lib/__tests__/admin.test.ts` mocks config; no network.

### Related code and docs

- changes: `src/lib/deployments.ts`
- changes: `src/lib/__tests__/deployments.test.ts`
- reads: `src/lib/__tests__/admin.test.ts`

### Test

Write first, in `src/lib/__tests__/deployments.test.ts` (a new file): "says a non-JSON answer is not JSON"
expects the message above. It fails today because the parse error is reported as "Could not reach Vercel".

## F33: Name the site header's navigation

### Goal

Every page has two `<nav>` landmarks (header and footer) and neither has a name, so a screen reader lists two
identical "navigation" landmarks. The header's nav gets the name "Main".

### Acceptance criteria

- [ ] `SiteHeader`'s `<nav>` has `aria-label="Main"`.
- [ ] Every link it has today stays, in the same order.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. No new links, no style changes.

### Related code and docs

- changes: `src/components/site-header.tsx`
- changes: `src/components/__tests__/site-header.test.tsx`
- reads: `src/components/site-footer.tsx`
- reads: `src/test/consistency.test.tsx`

### Test

Write first, in `src/components/__tests__/site-header.test.tsx`: "names its navigation Main" expects the markup to
match `/<nav[^>]*aria-label="Main"/`. It fails today because the header's `<nav className="flex items-center gap-6">`
has no `aria-label`.

## F34: Label the footer nav and its admin link

### Goal

The footer's `<nav>` has no name, and its "Settings" link goes to `/admin/settings` while the header's "Settings" goes
to the visitor's `/settings`: two links with one label and two targets. The footer nav is named "Footer" and the link
reads "Admin settings".

### Acceptance criteria

- [ ] `SiteFooter`'s `<nav>` has `aria-label="Footer"`.
- [ ] The link to `/admin/settings` reads "Admin settings".
- [ ] The Health and GitHub links stay.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Keep every href as it is (the consistency test checks them).

### Related code and docs

- changes: `src/components/site-footer.tsx`
- changes: `src/components/__tests__/site-footer.test.tsx`
- reads: `src/components/site-header.tsx`
- reads: `src/components/__tests__/site-header.test.tsx`
- reads: `src/test/consistency.test.tsx`

### Test

Write first, in the new `src/components/__tests__/site-footer.test.tsx` (render with `renderToStaticMarkup`, as
`site-header.test.tsx` does): "names its navigation and says which settings" expects `/<nav[^>]*aria-label="Footer"/`
and `/href="\/admin\/settings"[^>]*>Admin settings</`. It fails today because the nav has no label and the link reads
"Settings".

## F35: Add a global error page for the root layout

### Goal

`src/app/error.tsx` does not catch an error thrown by the root layout (`src/app/layout.tsx`); Next.js needs
`src/app/global-error.tsx` for that, and without it the visitor gets the bare built-in page. Add one with the same
words and rules as `error.tsx`.

### Acceptance criteria

- [ ] `src/app/global-error.tsx` is a Client Component that renders its own `<html>` and `<body>`.
- [ ] It says "Something went wrong", has a "Try again" button calling `retry()` and a link to `/`.
- [ ] It shows the error's `digest` when there is one, and never `error.message`.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Do not edit `src/app/error.tsx` or `src/app/layout.tsx`. It may not export `metadata`
(see the docs); use a `<title>` element instead.

### Related code and docs

- changes: `src/app/global-error.tsx`
- changes: `src/app/__tests__/global-error.test.tsx`
- reads: `src/app/error.tsx`
- reads: `src/app/__tests__/error.test.tsx`
- reads: `node_modules/next/dist/docs/app/api-reference/file-conventions/error.md`

### Test

Write first, in the new `src/app/__tests__/global-error.test.tsx`: "renders a whole document with a retry, a way home
and the digest, never the message" renders `<GlobalError error={...} retry={vi.fn()} />` with
`renderToStaticMarkup` and expects `<html`, `<body`, "Something went wrong", "Try again", `href="/"`, the digest, and
not the error's message. It fails today because `src/app/global-error.tsx` does not exist.

## F36: Announce the loading state on /requests

### Goal

`RequestsFallback` in `src/app/requests/page.tsx` puts `aria-label="Loading requests"` on a plain `<div>`, which
assistive tech ignores (a generic element has no name). Give it `role="status"` so the label is announced.

### Acceptance criteria

- [ ] The fallback has `role="status"` and still reads "Loading requests" (label or visually hidden text).
- [ ] The skeleton rows' classes are unchanged: only `role` is added.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Do not export anything new from the page file (Next.js checks a page's exports).
In the test, mock `next/cache`'s `io` as `src/app/requests/[id]/edit/__tests__/page.test.tsx` does.

### Related code and docs

- changes: `src/app/requests/page.tsx`
- changes: `src/app/requests/__tests__/page.test.tsx`
- reads: `src/app/requests/[id]/edit/__tests__/page.test.tsx`

### Test

Write first, in the new `src/app/requests/__tests__/page.test.tsx`: "announces that the requests are loading" renders
`<RequestsPage searchParams={Promise.resolve({})} params={Promise.resolve({})} />` with `renderToStaticMarkup` (the
async list suspends, so the fallback is what renders) and expects `role="status"` and "Loading requests". It fails
today because the fallback `<div>` has no role.

## F37: Link each status card on the admin overview

### Goal

`Overview` in `src/app/admin/overview.tsx` shows a card per status with its count, but the card leads nowhere; the
list filtered to that status already exists at `/requests?status=<status>`. Make each card a link to it.

### Acceptance criteria

- [ ] Each status card links to `/requests?status=open`, `/requests?status=in_progress` and `/requests?status=done`.
- [ ] Use `requestsHref({ status })` from `src/app/requests/request-filters.tsx` to build the address.
- [ ] The counts and the latest-requests table stay as they are.
- [ ] `npm run check` passes.

### Constraints

Change only the files below.

### Related code and docs

- changes: `src/app/admin/overview.tsx`
- changes: `src/app/admin/__tests__/overview.test.tsx`
- reads: `src/app/requests/request-filters.tsx`
- reads: `src/app/policies/page.tsx`

### Test

Write first, in `src/app/admin/__tests__/overview.test.tsx`: "links each status card to the list filtered by it"
expects the markup to contain `href="/requests?status=in_progress"` (and the other two). It fails today because the
cards are plain `Card`s with no link.

## F38: Announce the loading state on the admin overview

### Goal

`OverviewFallback` in `src/app/admin/page.tsx` puts `aria-label="Loading overview"` on a plain `<div>`, which
assistive tech ignores. Give it `role="status"` so the label is announced.

### Acceptance criteria

- [ ] The fallback has `role="status"` and still reads "Loading overview".
- [ ] The skeleton cards' classes are unchanged: only `role` is added.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Do not export anything new from the page file. In the test, mock `next/cache`'s
`io` as `src/app/requests/[id]/edit/__tests__/page.test.tsx` does.

### Related code and docs

- changes: `src/app/admin/page.tsx`
- changes: `src/app/admin/__tests__/page.test.tsx`
- reads: `src/app/admin/__tests__/overview.test.tsx`
- reads: `src/app/requests/[id]/edit/__tests__/page.test.tsx`

### Test

Write first, in the new `src/app/admin/__tests__/page.test.tsx`: "announces that the overview is loading" renders
`<AdminOverviewPage />` with `renderToStaticMarkup` (`OverviewData` is async, so the fallback renders) and expects
`role="status"` and "Loading overview". It fails today because the fallback `<div>` has no role.

## F39: Name each traces table by its heading

### Goal

`NumberTable` in `src/app/admin/traces/traces.tsx` puts an `<h2>` above each `<table>` but does not tie them, so the
3 tables ("Spend by tenant", "By prompt version", "Latest calls") have no accessible name. Tie each table to its
heading.

### Acceptance criteria

- [ ] Each heading has an `id`, and its `<table>` has `aria-labelledby` with that id.
- [ ] The ids are unique on the page.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Do not edit `src/components/ui/table.tsx` (its `Table` already passes props to
`<table>`).

### Related code and docs

- changes: `src/app/admin/traces/traces.tsx`
- changes: `src/app/admin/traces/__tests__/traces.test.tsx`
- reads: `src/components/ui/table.tsx`

### Test

Write first, in `src/app/admin/traces/__tests__/traces.test.tsx`: "names each table by its heading" finds the `id` of
the `<h2>` reading "Latest calls" and expects a `<table` with `aria-labelledby` equal to it (same for "Spend by
tenant"). It fails today because neither the headings nor the tables carry those attributes.

## F40: Name the inbox's Approve and Reject after the document

### Goal

In `InboxTable` every waiting row has buttons named just "Approve" and "Reject", so with two documents waiting a
screen reader can't tell which is which. Name each after its document, and show the full name on hover where the
cell truncates it.

### Acceptance criteria

- [ ] `EventButton` in `live.tsx` takes an optional accessible name and passes it to the button.
- [ ] A waiting row's buttons have `aria-label="Approve <name>"` and `aria-label="Reject <name>"`.
- [ ] The truncated name cell has `title="<name>"`.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Keep the actions and their hourly caps as they are; never show the uploader.

### Related code and docs

- changes: `src/app/admin/inbox/inbox-table.tsx`
- changes: `src/app/admin/inbox/live.tsx`
- changes: `src/app/admin/inbox/__tests__/inbox-table.test.tsx`
- reads: `src/app/admin/inbox/__tests__/inbox-page.test.tsx`
- reads: `src/components/pending-button.tsx`
- reads: `src/lib/inbox.ts`

### Test

Write first, in the new `src/app/admin/inbox/__tests__/inbox-table.test.tsx` (copy the item fixture and mocks from
`inbox-page.test.tsx`): "names Approve and Reject after the document" renders a waiting `invoice-0042.pdf` and expects
`aria-label="Approve invoice-0042.pdf"`, `aria-label="Reject invoice-0042.pdf"` and `title="invoice-0042.pdf"`. It
fails today because the buttons have only their visible label and the cell has no title.

## F41: Limit prompt share fields to whole numbers 0 to 100

### Goal

`SplitForm` in `src/app/admin/prompts/forms.tsx` gives each share a text input with only `inputMode="numeric"`, so
the browser accepts `150`, `-5` or `abc` and only the server refuses them (`setShares`: "a whole number from 0 to
100"). Let the field say the same rule.

### Acceptance criteria

- [ ] Each share input has `type="number"`, `min="0"`, `max="100"` and `step="1"`.
- [ ] Its `aria-label` and `name` (`share-<version>`) stay.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. `saveSplit` and `setShares` stay the guard; do not change them.

### Related code and docs

- changes: `src/app/admin/prompts/forms.tsx`
- changes: `src/app/admin/prompts/__tests__/forms.test.tsx`
- reads: `src/app/admin/prompts/actions.ts`
- reads: `src/lib/prompts.ts`

### Test

Write first, in `src/app/admin/prompts/__tests__/forms.test.tsx`: "takes only a whole number from 0 to 100 as a
share" expects each `name="share-<n>"` input to carry `type="number"`, `min="0"`, `max="100"` and `step="1"`. It fails
today because the input has none of them.

## F42: Cap the request form's fields at the schema's lengths

### Goal

`RequestForm` lets a person type any length into Title and Details; only the server says "Title can have at most 120
characters" (`src/lib/request-model.ts`). Set `maxLength` on both fields so the browser stops typing at the limit.

### Acceptance criteria

- [ ] The title input has `maxLength={120}`; the details textarea has `maxLength={2000}`.
- [ ] The form keeps `noValidate` and its server-side errors.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Do not change `request-model.ts`.

### Related code and docs

- changes: `src/app/requests/new/request-form.tsx`
- changes: `src/app/requests/new/__tests__/request-form.test.tsx`
- reads: `src/lib/request-model.ts`
- reads: `src/app/requests/new/__tests__/form-contract.test.tsx`

### Test

Write first, in `src/app/requests/new/__tests__/request-form.test.tsx`: "stops typing at the schema's limits" expects
`/<input[^>]*name="title"[^>]*maxlength="120"/` (attribute order may differ: match the tag, then the attribute) and
`maxlength="2000"` on the textarea. It fails today because neither field has `maxLength`.

## F43: Link a research finding's web source

### Goal

`ResearchSection` shows each finding's source as text in brackets, so a web source like `https://example.com` can't
be opened. Make an `http(s)` source a link that opens outside WorkBot; a knowledge-base source stays text.

### Acceptance criteria

- [ ] A source starting with `https://` or `http://` renders as `<a href="…" rel="noreferrer" target="_blank">`.
- [ ] A source like `policies/refunds#who-can-refund-what` stays plain text, with no `<a>`.
- [ ] Any other scheme (`javascript:`) is never a link.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Update the existing "[https://example.com]" assertion to match the link.

### Related code and docs

- changes: `src/app/requests/[id]/research-section.tsx`
- changes: `src/app/requests/[id]/__tests__/research-section.test.tsx`
- reads: `src/components/markdown.tsx`

### Test

Write first, in `src/app/requests/[id]/__tests__/research-section.test.tsx`: "links a web source and leaves a
knowledge source as text" expects `href="https://example.com"` with `rel="noreferrer"`, no `href` holding
`policies/refunds`, and no link for a `javascript:alert(1)` source. It fails today because every source is a
`<span>`.

## F44: Say when a recording has no timeline

### Goal

`RecordingsSection` renders `recording.summary` as an `<ol aria-label="Timeline">`; a recording whose summary is empty
shows an empty list and nothing that says why. Show "No timeline: nothing was described." instead.

### Acceptance criteria

- [ ] A recording with `summary: []` shows "No timeline" text and no empty `<ol aria-label="Timeline">`.
- [ ] A recording with spans renders as today.
- [ ] `npm run check` passes.

### Constraints

Change only the files below.

### Related code and docs

- changes: `src/app/requests/[id]/recordings-section.tsx`
- changes: `src/app/requests/[id]/__tests__/recordings-section.test.tsx`
- reads: `src/lib/recordings.ts`

### Test

Write first, in `src/app/requests/[id]/__tests__/recordings-section.test.tsx`: "says when a recording has no
timeline" renders `{ ...RECORDING, summary: [] }` and expects "No timeline" and no `aria-label="Timeline"`. It fails
today because the empty `<ol>` renders and no message does.

## F45: Say when a read document has no fields

### Goal

`DocumentFields` maps `Object.entries(data)` into a `<dl>`; a record with no fields renders an empty `<dl>` under the
document's name, which looks like a broken page. Show "No fields were read." instead.

### Acceptance criteria

- [ ] `DocumentFields` with `data={}` shows "No fields were read." and no `<dl>`.
- [ ] A record with fields renders as today.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. `labelOf` and `textOf` (also used by the inbox) stay as they are.

### Related code and docs

- changes: `src/app/requests/[id]/document-fields.tsx`
- changes: `src/app/requests/[id]/__tests__/documents-section.test.tsx`
- reads: `src/app/requests/[id]/documents-section.tsx`

### Test

Write first, in `src/app/requests/[id]/__tests__/documents-section.test.tsx`: "says when no fields were read"
renders `<DocumentFields data={{}} confidence={{}} review={[]} />` and expects "No fields were read." and no `<dl`. It
fails today because it renders an empty `<dl>`.

## F46: Show a denied tool call as not run, not done

### Goal

`ToolCall` marks every finished call that isn't `output-error` with "✓", so a call in state `output-denied` shows a
success tick beside the label "Not run" (`toolLabel` in `src/lib/chat-ui.ts`). Show a neutral mark for a denied call.

### Acceptance criteria

- [ ] A part in state `output-denied` renders `data-state="output-denied"`, "Not run", and no "✓".
- [ ] It shows no Output row.
- [ ] `output-available` still shows "✓"; `output-error` still shows "✕".
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Do not change `src/lib/chat-ui.ts`.

### Related code and docs

- changes: `src/components/tool-call.tsx`
- changes: `src/components/__tests__/tool-call.test.tsx`
- reads: `src/lib/chat-ui.ts`
- reads: `src/components/__tests__/message.test.tsx`

### Test

Write first, in the new `src/components/__tests__/tool-call.test.tsx`: "shows a denied call as not run" renders
`<ToolCall part={{ type: "tool-calculator", toolCallId: "t1", state: "output-denied", input: { expression: "1+1" },
approval: { id: "a1", approved: false } }} />` (cast to the part type if needed) and expects "Not run" and no "✓". It
fails today because the icon branch shows "✓" for anything not failed.

## F47: Show images in chat replies as links, not pictures

### Goal

`Markdown` renders `![x](https://host/p.png)` as an `<img>`, so a reply (or text a tool read) can make the browser
load any outside address: a known way to leak a conversation through an image URL. Render an image as a plain link
labelled with its alt text instead.

### Acceptance criteria

- [ ] `![chart](https://example.com/chart.png)` renders no `<img`, and a link to that URL reading "chart" with
      `rel="noreferrer"`.
- [ ] An image with no alt text reads "image".
- [ ] The existing security tests still pass.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Policies and chat replies both use `Markdown`; nothing else in them changes.

### Related code and docs

- changes: `src/components/markdown.tsx`
- changes: `src/components/__tests__/markdown.security.test.tsx`
- reads: `content/knowledge/AGENTS.md`

### Test

Write first, in `src/components/__tests__/markdown.security.test.tsx`: "never loads an image from a reply" renders
`![chart](https://example.com/chart.png)` and expects no `<img` and `href="https://example.com/chart.png"`. It fails
today because react-markdown renders `<img src="https://example.com/chart.png">`.

## F48: Say plainly when the chat is rate limited

### Goal

When `/api/chat` answers 429 it sends `{"error":"Too many requests","retryAfter":42}`, and the AI SDK makes the whole
body the error's message, so `Chat` shows "The reply failed: {"error":"Too many requests",…}". Turn that into words.

### Acceptance criteria

- [ ] An exported `replyError(error: Error | undefined): string` in `chat.tsx` returns "Too many messages for now. Try
      again in 42 seconds." for that body.
- [ ] Any other JSON body with an `error` string gives "The reply failed: <error>."; plain text keeps today's
      wording; no error gives "The reply failed."
- [ ] `Chat` shows `replyError(error)`.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Do not change the route or `src/lib/chat-ui.ts`.

### Related code and docs

- changes: `src/components/chat.tsx`
- changes: `src/components/__tests__/chat.test.tsx`
- reads: `src/app/api/chat/route.ts`
- reads: `src/app/api/chat/types.ts`

### Test

Write first, in `src/components/__tests__/chat.test.tsx`: "says plainly when the chat is rate limited" expects
`replyError(new Error('{"error":"Too many requests","retryAfter":42}'))` to be "Too many messages for now. Try again
in 42 seconds.", plus the other cases. It fails today because `replyError` does not exist and the raw JSON is shown.

## F49: Say plainly when the page generator is rate limited

### Goal

When `/api/generate` answers 429 its body has no `message`, so `useUIStream` reports "HTTP error: 429" and
`Generator` shows that in its alert. Show words a person understands.

### Acceptance criteria

- [ ] With `error.message === "HTTP error: 429"` the alert reads "Too many pages for now. Try again in a minute."
- [ ] Any other error shows its message as today.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Do not change the route.

### Related code and docs

- changes: `src/components/generator.tsx`
- changes: `src/components/__tests__/generator.test.tsx`
- reads: `src/app/api/generate/route.ts`
- reads: `src/components/__tests__/pending-button.test.tsx`

### Test

Write first, in `src/components/__tests__/generator.test.tsx`: "says plainly when it is rate limited" mocks
`useUIStream` from `@json-render/react` (as `pending-button.test.tsx` mocks `useFormStatus`) to return
`{ spec: null, isStreaming: false, error: new Error("HTTP error: 429"), send: vi.fn(), clear: vi.fn() }` and expects
"Too many pages for now" and not "HTTP error". It fails today because the alert prints `error.message`.

## F50: Say when copying a code block fails

### Goal

`CodeBlock`'s Copy button calls `navigator.clipboard.writeText` without a guard: over plain http `navigator.clipboard`
is undefined, the click throws an unhandled rejection, and nothing tells the person. Copy through a small helper that
never throws, and show "Copy failed" when it can't.

### Acceptance criteria

- [ ] An exported `copyText(text, clipboard?)` in `code-block.tsx` resolves `true` when `writeText` succeeds, `false`
      when the clipboard is missing or `writeText` rejects.
- [ ] An exported `copyLabel(result)` returns "Copied" for `true`, "Copy failed" for `false` and "Copy" for
      `null`; the button shows `copyLabel` of its last result and goes back to `null` after 1.5 s, as today.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Keep the button's `aria-label="Copy code"`.

### Related code and docs

- changes: `src/components/code-block.tsx`
- changes: `src/components/__tests__/code-block.test.tsx`
- reads: `src/components/markdown.tsx`

### Test

Write first, in the new `src/components/__tests__/code-block.test.tsx`: "copies, and says false instead of throwing"
expects `copyText("x", { writeText: async () => {} })` to resolve `true`, `copyText("x", undefined)` and
`copyText("x", { writeText: () => Promise.reject(new Error("denied")) })` to resolve `false`, and `copyLabel` to
give the 3 labels. It fails today because
`copyText` does not exist and `copy()` calls the clipboard directly.
