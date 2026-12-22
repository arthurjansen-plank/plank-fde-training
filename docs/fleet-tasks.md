# Fleet tasks

The open batch: small tasks for the agent fleet, written with `/brief` or `/linear-fleet` (one Linear ticket split into
tasks). `node scripts/fleet.mjs file docs/fleet-tasks.md` files each one as a GitHub issue labeled `fleet`. Numbers go
on from the batches in `docs/fleet/`, so a new task never shares a title with a filed one; a finished batch moves there.

## F65: Load each eval's cases from one module, with a smoke filter

### Goal

The 3 evals' cases are loaded in one place, so `npm run routes` (and later `npm run eval`) score the same cases, and
either can run only the smoke subset. When done, `src/lib/eval-suite.ts` exports `chatSuite`, `triageSuite` and
`extractSuite`, each `(options?: { smoke?: boolean }) => Promise<Suite>`, where `Suite` is one discriminated union:
`{ task: "chat"; cases: GoldenCase[] } | { task: "triage"; cases: IntakeCase[] } | { task: "extract"; cases:
ExpectedDocument[] }`, and `suiteFor(task: EvalTask, options)` picks one. With `smoke: true` only the cases marked
`smoke` are kept. `cli/routes.ts` loads its cases through `suiteFor` and takes a new `--smoke` flag.

Part of WB-112: Give every eval case a source, and share the suites.

### Acceptance criteria

- [ ] `src/lib/__tests__/eval-suite.test.ts`: "loads every case of each task" expects `chatSuite()`, `triageSuite()`
      and `extractSuite()` to hold as many cases as `loadGolden()`, `loadIntake()` and `loadExpected()`.
- [ ] `src/lib/__tests__/eval-suite.test.ts`: "keeps only the smoke cases" expects each suite with `{ smoke: true }` to
      be non-empty and every case in it to have `smoke: true`.
- [ ] `suiteFor("triage", {})` returns a suite whose `task` is `"triage"`.
- [ ] `cli/__tests__/routes.test.ts`: `--smoke` is parsed, and a test shows `npm run routes` builds its runs from
      `suiteFor` (the chat run gets the chat suite's cases).
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Don't change `src/lib/route-eval.ts`, `src/lib/eval.ts`, `src/lib/extract-eval.ts`,
`cli/eval.ts` or the eval files in `content/eval/`: other tasks change those. Without `--smoke`, `npm run routes`
scores exactly the cases it scores today. No model call in tests.

### Related code and docs

- changes: `src/lib/eval-suite.ts`
- changes: `src/lib/__tests__/eval-suite.test.ts`
- changes: `cli/routes.ts`
- changes: `cli/__tests__/routes.test.ts`
- reads: `src/lib/route-eval.ts`
- reads: `src/lib/eval.ts`
- reads: `src/lib/extract-eval.ts`

### Test

Write first, in `src/lib/__tests__/eval-suite.test.ts`: "keeps only the smoke cases". It fails today because
`src/lib/eval-suite.ts` doesn't exist.

## F66: Check forbidden phrases and missing tools before the judge

### Goal

Code checks score first, and the judge model only what they can't; the summary says how big a change is only noise.
When done, in `src/lib/eval.ts`:

- `answer(question, { system, model, tools, onToolCall })` takes an optional `onToolCall(name: string)`, called once
  per tool call the reply made (from the steps of `generateText`); it still returns the text.
- `judge(golden, reply, model, called?: string[])`: a forbidden phrase, an empty reply, or (when `called` is given) a
  `mustCall` tool missing from `called` scores 0 without asking the model, and sets `violation` (the phrase,
  `"no reply"`, or `"no call to <tool>"`), so `violations()` counts it as a hard failure. With `called` left out, the
  tool check is skipped, as today.
- `stats(scores)` also returns `stderr`, the spread over √n.
- `detectable(sd, n)` returns 1.96 · sd · √(2/n): the smallest change in the mean of n cases that isn't noise.
- `formatTotals(rows)` ends with `A change under 0.0x is noise at this size.`, from `detectable` with the spread of the
  per-case means and the number of cases, to 2 decimals.

Part of WB-116: Check forbidden phrases and missing tools before the judge.

### Acceptance criteria

- [ ] `src/lib/__tests__/eval.test.ts`: "scores a missing tool 0 without the model" gives a case with
      `mustCall: ["calculator"]`, `called: []` and a mock model that throws if asked, and expects score 0 and
      `violation: "no call to calculator"`.
- [ ] The same file: an empty reply has `violation: "no reply"`; with `called: ["calculator"]` the judge model is
      asked; with `called` left out the tool check is skipped.
- [ ] `detectable(0.2, 30)` is about 0.101, `stats([0, 1]).stderr` is about 0.354, and `formatTotals` ends with the
      noise sentence.
- [ ] A test with a mock model that calls a tool shows `onToolCall` gets its name.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Don't change `cli/eval.ts`, `src/lib/route-eval.ts` or the eval files: other tasks do.
Callers that pass no `called` behave as today, except that an empty reply now counts in `violations()`. Use the mock
models in `src/test/mock-model.ts`; no real model call.

### Related code and docs

- changes: `src/lib/eval.ts`
- changes: `src/lib/__tests__/eval.test.ts`
- reads: `src/test/mock-model.ts`
- reads: `cli/eval.ts`
- reads: `src/lib/web-chat.ts`

### Test

Write first, in `src/lib/__tests__/eval.test.ts`: "scores a missing tool 0 without the model". It fails today because
`judge` takes no `called` and never reads `mustCall`.
