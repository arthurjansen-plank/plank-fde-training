# Fleet tasks

The open batch: small tasks for the agent fleet, written with `/brief` or `/linear-fleet` (one Linear ticket split into
tasks). `node scripts/fleet.mjs file docs/fleet-tasks.md` files each one as a GitHub issue labeled `fleet`. Numbers go
on from the batches in `docs/fleet/`, so a new task never shares a title with a filed one; a finished batch moves there.

## F63: Give every eval case a source and a smoke flag

### Goal

Every case in the 3 evals says where it came from, and whether it is in the small subset that runs on every pull
request. When done, `GoldenCase` and `IntakeCase` in `src/lib/eval.ts` and each document in `Expected`
(`src/lib/extract-eval.ts`) have `source: "golden" | "trace" | "synthetic"` (required) and `smoke: boolean` (default
`false`). `GoldenCase` also takes 2 new kinds, `action` and `safety` (in `CASE_KINDS`), and an optional
`mustCall: string[]`, the tools a good reply calls. The 42 cases in the 3 files carry `"source": "golden"`, and the
first 4 chat cases, 4 triage messages and 4 documents carry `"smoke": true`.

Part of WB-112: Give every eval case a source, and share the suites.

### Acceptance criteria

- [ ] `src/lib/__tests__/eval.test.ts`: "refuses a case without a source" expects `loadGolden` and `loadIntake` to
      throw on a file whose case has no `source`.
- [ ] `src/lib/__tests__/eval.test.ts`: "loads the 3 eval files with sources" loads `content/eval/golden.json`,
      `intake.json` and `documents/expected.json`, and expects 12, 12 and 18 cases, each with `source`, and 4 with
      `smoke: true` in each.
- [ ] A golden case of kind `action` with `mustCall: ["calculator"]` parses; `mustCall` on another kind is allowed but
      optional.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Don't change how a case is scored (`judge`, `triageScore`, `scoreFields`) or what the
CLIs print. Keep every existing field and id; only add `source` and `smoke`. Keep the JSON files' 2-space format. The 2 `IntakeCase` fixtures in `route-eval.test.ts` get `source: "golden"`.

### Related code and docs

- changes: `src/lib/eval.ts`
- changes: `src/lib/extract-eval.ts`
- changes: `src/lib/__tests__/eval.test.ts`
- changes: `content/eval/golden.json`
- changes: `content/eval/intake.json`
- changes: `content/eval/documents/expected.json`
- changes: `src/lib/__tests__/route-eval.test.ts`
- reads: `src/lib/__tests__/extract-eval.test.ts`
- reads: `cli/eval.ts`

### Test

Write first, in `src/lib/__tests__/eval.test.ts`: "refuses a case without a source". It writes a golden file whose one
case has no `source` to a temporary folder and expects `loadGolden(file)` to throw. It fails today because
`GoldenCase` has no `source` field, so the case parses.

## F64: Judge on the model the chat doesn't run on

### Goal

The judge grades replies on a model other than the one that wrote them. Today `routes.judge` in
`src/lib/routing.ts` is `["anthropic/small", "anthropic/large"]`: Haiku grades Haiku's own chat replies. When done it
is `["anthropic/large"]`, with no fallback: a judge that changed model in the middle of a run would change the scores
without saying so, so the run should fail instead. Decision D19 in `brain/architecture/decisions.md` records it, and
the judge row of the table in `docs/routing.md` says why.

Part of WB-117: Judge on the model the chat doesn't run on.

### Acceptance criteria

- [ ] `src/lib/__tests__/routing.test.ts`: "judges on the large model only (D19)" expects `routes.judge` to equal
      `["anthropic/large"]`.
- [ ] D19 follows D18 in `brain/architecture/decisions.md`, in D18's shape (Decided, Why, Costs, To reverse), titled
      "Evals as the development loop": the judge is fixed on Sonnet, a model the chat doesn't run on, and D18's judge
      row is superseded. D18 gets a line "**Superseded in part** (2026-12-22) by D19: …", in the form D15 has
      for D18.
- [ ] The judge row in `docs/routing.md` reads **large**, with the reason: a model doesn't grade its own replies, and
      no fallback keeps every score comparable.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Don't change any other task's routes, `chain`, `modelFor` or the `ROUTES` override
(`judge=anthropic/small` must still work). No model call in tests.

### Related code and docs

- changes: `src/lib/routing.ts`
- changes: `src/lib/__tests__/routing.test.ts`
- changes: `brain/architecture/decisions.md`
- changes: `docs/routing.md`
- reads: `brain/style/writing.md`
- reads: `cli/eval.ts`

### Test

Write first, in `src/lib/__tests__/routing.test.ts`: "judges on the large model only (D19)" expects
`routes.judge` to equal `["anthropic/large"]`. It fails today because `routes.judge` is
`["anthropic/small", "anthropic/large"]`.
