# Fleet tasks

The open batch: small tasks for the agent fleet, written with `/brief` or `/linear-fleet` (one Linear ticket split into
tasks). `node scripts/fleet.mjs file docs/fleet-tasks.md` files each one as a GitHub issue labeled `fleet`. Numbers go
on from the batches in `docs/fleet/`, so a new task never shares a title with a filed one; a finished batch moves there.

## F91: Let the model propose a rule a person approves

### Goal

A person describes a rule in one sentence, the model writes it as one line of the rule language, WorkBot checks the
line and shows what it would change on stored records, and only a person's `--approve` adds it to the customer's rules.
Configuration becomes a place where the agent does safe work. Part of WB-168: Let the model propose rules a person
approves.

### Acceptance criteria

- [ ] `src/lib/rule-language.ts` exports `RULE_GRAMMAR`, the Ohm grammar's source it already builds the parser from.
- [ ] `src/lib/rule-proposal.ts` exports `proposeRule(sentence, model, { rules, teams })`: one `generateText` call whose instructions hold `RULE_GRAMMAR`, the fields each kind reads (`ticket`: title, body, team; `contact`: phone, email, company; `invoice`: total), the customer's team ids and the rules so far (`printRules`), and which asks for one line, or `NONE` when the sentence asks for no rule the language can write. The line must parse to exactly one rule whose id isn't taken and whose team (for a route) is one of `teams`; otherwise it goes back to the model once, with the error, and a second failure returns `{ ok: false, error }`. `NONE` returns `{ ok: false, refused: true }`. Success returns `{ ok: true, rule, line }`.
- [ ] `dryRun(rule, { limit = 100 })` applies the rule alone to up to 100 stored records of its kind, newest first (tickets from the `tickets` table, contacts from `contacts`, invoices from the stored documents of kind `invoice`), and lists each change (`{ id, field, from, to }`). A ticket's team that a rule set (`teamRule`) counts as unset, so the dry run shows where the new rule would route it.
- [ ] `approve(rule, { customerId })` appends the printed line to `content/customers/<customerId>.rules` (created with a comment line if missing), then parses the whole file again and throws, leaving the file as it was, if it no longer parses.
- [ ] `cli/rule.ts` (`npm run rule "<sentence>" [-- --approve]`, already in `package.json`) proposes with `modelFor("triage")`, prints the line, the dry run (one line per change, and a count), and with `--approve` adds it and prints the file's path. It refuses an empty sentence. Keep it a thin loop over `rule-proposal.ts`.
- [ ] The tests below pass, and `npm run check` passes.

### Constraints

Change only the files below. Don't change `content/customers/*.rules` in the tests: write to a temporary folder (give
`approve` a `root` option, the repository by default). The model is faked with `mockModel` or `mockTextModel` from
`src/test/mock-model.ts` in the unit tests, and PGlite holds the stored records. The live test calls the real model
(Haiku, under $0.01) and runs only with `npm run test:live`.

### Related code and docs

- changes: `src/lib/rule-language.ts`
- changes: `src/lib/rule-proposal.ts`
- changes: `src/lib/__tests__/rule-proposal.test.ts`
- changes: `src/lib/__tests__/rule-proposal.live.test.ts`
- changes: `cli/rule.ts`
- reads: `src/lib/rules.ts`
- reads: `src/lib/customer.ts`
- reads: `src/lib/tickets.ts`
- reads: `src/lib/contacts.ts`
- reads: `src/lib/documents.ts`
- reads: `src/test/mock-model.ts`
- reads: `src/lib/__tests__/context.live.test.ts`
- reads: `cli/extract.ts`
- reads: `docs/config.md`

### Test

Write first, in `src/lib/__tests__/rule-proposal.test.ts`: "sends the parse error back once, then takes the fixed line"
(a scripted model answers a typo, then a good line; the second call's prompt holds the error), "returns the refusal on
NONE", "refuses a team the customer lacks after one retry", "dry-runs a routing rule on 2 stored tickets" (2 of 3 tickets
mention the word; 2 changes listed) and "approves into the file, one line longer, and it still parses". In
`src/lib/__tests__/rule-proposal.live.test.ts`: "the real model writes a routing rule that parses and routes to the right
team" (a sentence about password resets going to operations; the rule, applied to such a ticket, sets `team:
operations`). They fail today because `src/lib/rule-proposal.ts` doesn't exist.
