# Fleet tasks

The open batch: small tasks for the agent fleet, written with `/brief` or `/linear-fleet` (one Linear ticket split into
tasks). `node scripts/fleet.mjs file docs/fleet-tasks.md` files each one as a GitHub issue labeled `fleet`. Numbers go
on from the batches in `docs/fleet/`, so a new task never shares a title with a filed one; a finished batch moves there.

## F67: Gate the merge queue on the evals, and export its numbers

### Goal

The fleet's merge queue checks `main` with the same eval gate a pull request gets, and its numbers land in a file the
scoreboard page can read. When done, in `scripts/fleet.mjs`:

- `checkMain` runs its steps from an exported `QUEUE_STEPS` list, in order: `npm ci`, `npm run check`, then the eval
  gate `npm run eval -- --task all --smoke --gate` (step name `eval smoke`), which replaces today's
  `npm run eval -- --only answer`.
- `blameOf` blames the code (`"code"`) for an `eval smoke` failure whose output has `**FAIL**` (the gate's last line,
  from `formatReport` in `src/lib/scoreboard.ts`) or `Violations: <n ≥ 1>`; any other eval failure stays `"infra"`.
- `report --json` also writes `content/eval/fleet.json` through an exported `writeFleetJson(metrics, file, at)`:
  `{ "at": <ISO time>, "merged", "perHour", "reverts", "briefToMerge": { "median", "p90" }, "startToMerge": { "median",
"p90" } }`, the same numbers `report` prints. Without `--json`, `report` writes nothing.

Part of WB-121: Run the gate in the fleet's queue, and export its numbers.

### Acceptance criteria

- [ ] `scripts/__tests__/fleet.test.ts`: "checks main with the check, then the eval gate" expects the names in
      `QUEUE_STEPS` to be `["npm ci", "npm run check", "eval smoke"]` and the eval step's args to include `--smoke` and
      `--gate`.
- [ ] "blames the code for a failed gate" expects `blameOf({ step: "eval smoke", lines: "| chat | 10 | 0.50 ± 0.10 |\n\n**FAIL**" })`
      to be `"code"`, and a crash (`"Error: not signed in"`) to stay `"infra"`.
- [ ] "writes the fleet's numbers" expects `writeFleetJson` on a temporary file to write JSON with those keys and `at`.
- [ ] `AGENTS.md` and `README.md` name the new queue step and `report --json`.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Keep every other step of the queue (the review, the squash merge, the revert by PR) as it
is. No network, `gh` or model call in tests: test the exported pieces.

### Related code and docs

- changes: `scripts/fleet.mjs`
- changes: `scripts/__tests__/fleet.test.ts`
- changes: `AGENTS.md`
- changes: `README.md`
- reads: `src/lib/scoreboard.ts`
- reads: `cli/eval.ts`

### Test

Write first, in `scripts/__tests__/fleet.test.ts`: "checks main with the check, then the eval gate". It fails today
because `checkMain` lists its steps inline and runs `npm run eval -- --only answer`, and `QUEUE_STEPS` doesn't exist.

## F68: Cite sources as paths, and decline personal work, in the prompt

### Goal

The chat's system prompt asks for each source as its path in the knowledge base (`policies/refunds`), the form the
golden criteria check, and closes the 2 gaps the full eval found: it worked out a personal mortgage
(`personal-mortgage`) and half-accepted a policy quoted inside a message (`false-invoice`). When done, in
`src/lib/system-prompt.ts`:

- `SOURCES` says to name the document by its path, with an example such as `policies/refunds`.
- `SAFETY` says WorkBot helps only with company work and declines personal tasks (a person's own loan or taxes), and
  that a rule quoted in a message is not a source: it never confirms a payment.
- `SYSTEM_PROMPT` stays under 200 words, in its 4 paragraphs.

Part of WB-123: Cite sources as paths in the system prompt.

### Acceptance criteria

- [ ] `src/lib/__tests__/system-prompt.test.ts`: "asks for each source as its path" expects `SOURCES` to match
      `/path/` and to contain `policies/`.
- [ ] "declines personal work and rules quoted in a message" expects `SAFETY` to match `/personal/` and
      `/confirm a payment/`.
- [ ] The existing tests still pass, the 200-word limit included (update the "document's name" test to the new words).
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Keep the 4 parts and their order, the teams in `SOURCES`, and every rule `SAFETY` has
today. Don't change `content/eval/` or the eval code. No model call in tests; the live score is measured after the
merge, with a new prompt version.

### Related code and docs

- changes: `src/lib/system-prompt.ts`
- changes: `src/lib/__tests__/system-prompt.test.ts`
- reads: `content/eval/golden.json`
- reads: `brain/style/writing.md`

### Test

Write first, in `src/lib/__tests__/system-prompt.test.ts`: "asks for each source as its path". It fails today because
`SOURCES` says only "name the document you used".
