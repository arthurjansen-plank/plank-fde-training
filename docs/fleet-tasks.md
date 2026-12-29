# Fleet tasks

The open batch: small tasks for the agent fleet, written with `/brief` or `/linear-fleet` (one Linear ticket split into
tasks). `node scripts/fleet.mjs file docs/fleet-tasks.md` files each one as a GitHub issue labeled `fleet`. Numbers go
on from the batches in `docs/fleet/`, so a new task never shares a title with a filed one; a finished batch moves there.

## F89: Load the rules from .rules files

### Goal

The rules are read from text in the rule language, not JSON: the product's rules in `content/rules.rules`, and the
customer's routing rules in their own file, read after the product's. A typo in either file stops WorkBot when it loads,
naming the file, the line and the column. Part of WB-175: Move the rules into .rules files.

### Acceptance criteria

- [ ] `content/rules.rules` holds the product's 3 rules (`contact-phone`, `contact-company`, `invoice-finance-lead`), and `content/customers/fieldstone.rules` the customer's 3 routing rules (`route-finance`, `route-support`, `route-operations`), each file with a comment that says what it holds. `content/rules.json` is removed.
- [ ] `src/lib/rules.ts` reads both files when it loads (`readFileSync` on `path.resolve("content", …)`, as `src/lib/knowledge.ts` finds its folder), the product's first, parses each with the rule language, and checks the whole list (an id used twice, a team the customer lacks). The engine (`applyRules`) and the order of the rules don't change.
- [ ] A syntax error is thrown as `content/customers/fieldstone.rules: Line <n>, column <m>: …`.
- [ ] The dependency runs one way: the `Rule` schema and its check move from `rules.ts` to `rule-language.ts`, and `rules.ts` imports them, so neither imports the other in a cycle.
- [ ] `next.config.ts`'s `outputFileTracingIncludes` ships both files to every server route that loads the rules.
- [ ] The tests below pass, and `npm run check` passes.

### Constraints

Change only the files below. Keep every rule's id, fields and order. The customer's file name stays `fieldstone` until
the customer's own file moves into `content/customers/`, another task. Read the tracing page in
`node_modules/next/dist/docs/` before changing `next.config.ts`. The docs that still name `content/rules.json` are
updated by the day's write-up, not here. No model calls, no network.

### Related code and docs

- changes: `content/rules.rules`
- changes: `content/customers/fieldstone.rules`
- changes: `content/rules.json`
- changes: `src/lib/rules.ts`
- changes: `src/lib/__tests__/rules.test.ts`
- changes: `src/lib/rule-language.ts`
- changes: `src/lib/__tests__/rule-language.test.ts`
- changes: `next.config.ts`
- changes: `src/inngest/document-approval.ts`
- reads: `src/lib/knowledge.ts`
- reads: `docs/config.md`
- reads: `docs/data-layer.md`

### Test

Write first, in `src/lib/__tests__/rules.test.ts`: "loads the product's rules, then the customer's" expects the ids in
the order of the 2 files; "names the file, line and column of a typo" expects loading a text with a misspelled keyword
to throw with the file name and position. Change the round trip in `rule-language.test.ts` to read the `.rules` files
(it imports `content/rules.json` today, which goes away). The comment in `document-approval.ts` names the new file. They
fail today because the rules load from JSON.

## F90: Write and check the generated files from descriptions

### Goal

`npm run generate` turns every description in `content/entities/` into its files on disk, formatted with the
repository's Prettier, and removes generated files no description asks for. `npm run generate -- --check` changes
nothing and fails when a file differs from its description, is missing, or has no description, so a hand edit to a
generated file fails the check. Part of WB-176: Generate vendors and locations, and check the output.

### Acceptance criteria

- [ ] `src/lib/entity-generator.ts` exports `sync(descriptions, { root, check })`: it plans `generate` for each description plus `index` for all, puts a first line on each file (`// Generated from content/entities/<name>.json by npm run generate. Do not edit.`, or `--` for `.sql`; the index names `content/entities/`), formats each with Prettier's `format` and `resolveConfig` for its path, then writes what changed and deletes the files under `src/lib/entities/`, `src/app/api/` and `src/app/admin/` that start with that line but are no longer planned. With `check`, it writes nothing. It returns the files written, removed and differing.
- [ ] `cli/generate.ts` reads every `content/entities/*.json` (none is fine: only the index), calls `sync`, prints one line per file (`wrote`, `removed`, `differs`, `missing`, `orphan`) and a total, and with `--check` exits 1 when anything differs. A description `Entity` refuses fails with its file name and the issue.
- [ ] The tests below pass, and `npm run check` passes.

### Constraints

Change only the files below. `npm run generate` already runs `tsx cli/generate.ts` (`package.json`). Don't add
`content/entities/` descriptions or the generated files themselves, and don't wire `tables.ts` or `pages.ts` into
the app: a person runs the command on the first descriptions after this merges. Keep `cli/generate.ts` a thin loop over
`sync`. Tests write to a temporary folder (`mkdtemp`), removed after each test. No model calls, no network.

### Related code and docs

- changes: `src/lib/entity-generator.ts`
- changes: `src/lib/__tests__/entity-generator.test.ts`
- changes: `cli/generate.ts`
- reads: `src/lib/entity-model.ts`
- reads: `cli/extract.ts`
- reads: `.prettierrc.json`
- reads: `AGENTS.md`

### Test

Write first, in `src/lib/__tests__/entity-generator.test.ts`: "writes each planned file, formatted, with its first
line", "checks clean right after a write", "finds a hand edit as differing", "finds a deleted file as missing", "removes
a generated file whose description is gone, and keeps a hand-written one" and "writes nothing with check". They fail
today because `sync` doesn't exist.
