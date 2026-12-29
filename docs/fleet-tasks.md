# Fleet tasks

The open batch: small tasks for the agent fleet, written with `/brief` or `/linear-fleet` (one Linear ticket split into
tasks). `node scripts/fleet.mjs file docs/fleet-tasks.md` files each one as a GitHub issue labeled `fleet`. Numbers go
on from the batches in `docs/fleet/`, so a new task never shares a title with a filed one; a finished batch moves there.

## F80: Route tickets and clean contacts with the rule table

### Goal

Every ticket and contact WorkBot stores has been through `content/rules.json` first: a GitHub issue gets the team its
words route it to, with the id of the rule that did it, and a sender's phone is stored in E.164 with a company from
their email's domain. `find_contact` then finds a contact by a phone typed any way. Part of WB-162: Apply the rules on
every upsert and in find_contact.

### Acceptance criteria

- [ ] `fromIssue` in `src/lib/unified.ts` runs `applyRules("ticket", …)` on the issue's title and body: an issue whose words match a `route` rule gets that rule's `team` and its id in `teamRule`; one that matches none keeps both null. A list and a webhook both map through `fromIssue`, so both are routed.
- [ ] `fromDocument` runs `applyRules("contact", …)` on the sender: `(555) 123-4567` is stored as `+15551234567`, a number it can't read is kept as written, and a sender at `ana@acme.com` with no company gets `acme.com` (not for `gmail.com` and the other personal domains in the rule).
- [ ] `findContacts` in `src/lib/contacts.ts` also matches the E.164 form of the words when they read as a phone, so `find_contact` with `(555) 123-4567`, `555.123.4567` or `+1 555 123 4567` finds the contact stored as `+15551234567`. Words that aren't a phone search as before.
- [ ] The tests below pass, and `npm run check` passes.

### Constraints

Change only the files below. Don't change `src/lib/rules.ts` or `content/rules.json`; call `applyRules` as it is. Don't
change `src/lib/tickets.ts` (another task changes it): routing happens in the mapping, before the upsert. No network;
PGlite in the tests. A trial run found one other test this breaks: "maps a document of each kind, or none" in
`unified.test.ts`, which must expect the cleaned phone and company.

### Related code and docs

- changes: `src/lib/unified.ts`
- changes: `src/lib/__tests__/unified.test.ts`
- changes: `src/lib/contacts.ts`
- changes: `src/lib/__tests__/contacts.test.ts`
- reads: `src/lib/rules.ts`
- reads: `content/rules.json`
- reads: `src/lib/tickets.ts`
- reads: `src/AGENTS.md`

### Test

Write first, in `src/lib/__tests__/unified.test.ts`: "routes an issue by its words" expects `fromIssue` on an issue
titled "Refund for invoice 12" to have team `finance` and teamRule `route-finance`, and one titled "Hello" to have both
null. In `src/lib/__tests__/contacts.test.ts`: "a phone typed with brackets finds the E.164 contact" upserts the contact
`fromDocument` makes from an invoice whose `vendor_phone` is `+1 555 123 4567` and expects `findContacts` on
`(555) 123-4567` to return it. They fail today because `fromIssue` sets no team and `fromDocument` stores the phone as
written.

## F81: Flag invoices over the threshold for the finance lead

### Goal

An invoice whose total is over the rule table's threshold ($5,000) never files itself: it waits in the inbox's review
list, with its total in doubt, and the finance lead is the one asked to check it. Part of WB-162: Apply the rules on
every upsert and in find_contact.

### Acceptance criteria

- [ ] In the `extract` step of `src/inngest/document-approval.ts`, an invoice record goes through `applyRules("invoice", record)`. When it comes back with `flag` set, `total` joins the fields in `review` (once, even when the model already doubted it), so the row is `awaiting_review`.
- [ ] The review request for a flagged invoice goes to the flag's recipient (`finance_lead`) instead of `reviewers`, and says the total is over the threshold; an unflagged one is asked of `reviewers` as today.
- [ ] An invoice at or under the threshold, and every other kind, files as before.
- [ ] The tests below pass, and `npm run check` passes.

### Constraints

Change only the files below. Don't change `src/lib/rules.ts`, `content/rules.json` or the invoice schema; the flag is
not a field of the record (keep the stored `record` as the model read it). Mock the model calls as the existing tests
do; no network.

### Related code and docs

- changes: `src/inngest/document-approval.ts`
- changes: `src/inngest/__tests__/document-approval.test.ts`
- reads: `src/lib/rules.ts`
- reads: `content/rules.json`
- reads: `src/lib/notify.ts`
- reads: `src/lib/inbox.ts`
- reads: `src/AGENTS.md`

### Test

Write first, in `src/inngest/__tests__/document-approval.test.ts`: "an invoice over $5,000 waits for the finance lead"
runs the workflow on an invoice whose total is 7,200 and every field sure, and expects the row `awaiting_review` with
`total` in `review`, and a notification to `finance_lead`. It fails today because a record with every field sure skips
the review.

## F82: Log the copy's lag and reconcile it nightly

### Goal

Each time a ticket reaches the copy, WorkBot logs how far behind the source it was, by path; and a nightly
reconciliation reads every issue, fixes what the pulls missed and drops what vanished, logging each fix. The dashboard
(a later task) reads these numbers, so nobody has to guess how old the copy is. Part of WB-157: Sync and reconcile with
lag logged.

### Acceptance criteria

- [ ] `src/lib/schema.ts` adds a `ticket_events` table: `id` bigserial, `source`, `ticket_id`, `path` (`pull`, `webhook` or `reconcile`), `kind` (`lag`, `missed` or `gone`), `lag_ms` integer or null, `at` timestamptz default now(); an index on `at`.
- [ ] `src/lib/tickets.ts` exports `logLag(path, tickets, now?)`, one `lag` row per ticket with `lag_ms` = now minus its `updatedAt` (never below 0), in one statement. `pullTickets` logs `pull` lags for what it got, except on the first pull of a source (no `since`): the backfill is not a lag.
- [ ] `reconcileTickets(mcp, repo, now?)` reads every issue page (`issuePages` without `since`), upserts each issue that is missing from the copy or newer than its row and logs it `missed` (with its lag), deletes each row of that source the pages no longer hold and logs it `gone` (lag null), and returns `{ missed, gone }`.
- [ ] `lagSummary(hours, now?)` returns the copy's size, the median `lag_ms` by `webhook` and by `pull` in the window (null with none), and the `missed` and `gone` counts in it.
- [ ] `src/inngest/events.ts` adds `ticketsReconcileRequested` (`tickets/reconcile-requested`, no data). The function in `src/inngest/sync-tickets.ts` also runs at `0 3 * * *` and on that event, and then reconciles (one step, `reconcile`) instead of pulling; it still skips without a ticketing system, one run at a time. Check in `node_modules/inngest` how a handler tells which cron fired.
- [ ] The database MCP tests list the new table. The tests below pass, and `npm run check` passes.

### Constraints

Change only the files below. Don't change `src/lib/unified.ts` or `src/lib/contacts.ts` (another task changes them).
Keep `upsertTickets` as it is. Mapping WorkBot's requests and the contacts in the sync is a later task: leave
the pull's step as it is, beside the new `reconcile` step. SQL values in `$1, $2` params, every row parsed with Zod. A fake MCP in the tests, as
`tickets.test.ts` does (it pages by 2); no network. A trial run found the new table breaks the 2 tests in
`database.test.ts` that list the tables, and nothing else.

### Related code and docs

- changes: `src/lib/schema.ts`
- changes: `src/lib/tickets.ts`
- changes: `src/lib/__tests__/tickets.test.ts`
- changes: `src/inngest/events.ts`
- changes: `src/inngest/sync-tickets.ts`
- changes: `src/inngest/__tests__/sync-tickets.test.ts`
- changes: `src/mcp/__tests__/database.test.ts`
- reads: `src/lib/unified.ts`
- reads: `src/lib/db.ts`
- reads: `src/AGENTS.md`

### Test

Write first, in `src/lib/__tests__/tickets.test.ts`: "reconcile logs a missed change and a vanished issue" pulls 3
issues from the fake, then changes one and removes another behind the copy's back, runs `reconcileTickets`, and expects
`{ missed: 1, gone: 1 }`, the changed row updated, the removed row deleted, and one `missed` and one `gone` row in
`ticket_events`. "the backfill is not a lag" expects no `lag` rows after a first pull and one per issue after the next.
In `src/inngest/__tests__/sync-tickets.test.ts`: "reconciles at night and on request" and "skips without a ticketing
system". They fail today because `ticket_events` and `reconcileTickets` don't exist.
