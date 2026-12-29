# Fleet tasks

The open batch: small tasks for the agent fleet, written with `/brief` or `/linear-fleet` (one Linear ticket split into
tasks). `node scripts/fleet.mjs file docs/fleet-tasks.md` files each one as a GitHub issue labeled `fleet`. Numbers go
on from the batches in `docs/fleet/`, so a new task never shares a title with a filed one; a finished batch moves there.

## F83: Receive GitHub's issue webhooks into the copy

### Goal

GitHub tells WorkBot the moment an issue changes, so the copy is seconds behind instead of up to 15 minutes, and each
delivery's lag is logged on the `webhook` path. A delivery GitHub didn't sign is refused. Part of WB-158: Receive GitHub
issue webhooks.

### Acceptance criteria

- [ ] `POST /api/github-webhook` (`src/app/api/github-webhook/`, the 3 files of `src/app/api/AGENTS.md`) checks `X-Hub-Signature-256` (`sha256=` and the HMAC-SHA256 of the raw body with `GITHUB_WEBHOOK_SECRET`, read through `env` as `src/lib/github.ts` does, compared with `timingSafeEqual`) before it parses anything: a missing or wrong signature, or no secret set, answers 401.
- [ ] An `issues` delivery (`X-GitHub-Event: issues`) for the repository in `GITHUB_REPO` maps `issue` through `fromIssue` (labels as names or as objects), upserts it with `upsertTickets`, logs its lag with `logLag("webhook", …)` and answers 200. A `deleted` action removes the row with a new `deleteTickets(ids)` in `src/lib/tickets.ts` and answers 200.
- [ ] Another event (such as `ping`) or another repository answers 204 and writes nothing; a signed body that isn't an issues payload answers 400 with the issues.
- [ ] README's Routes table gets a row for `/api/github-webhook`.
- [ ] The tests below pass, and `npm run check` passes.

### Constraints

Change only the files below. Read the body once, as text, for both the signature and the JSON. Don't change
`src/lib/unified.ts` or `src/lib/schema.ts`. No network; PGlite in the tests; sign the test bodies with a test secret
(`vi.stubEnv`). A trial run found that a new route breaks only "lists every route the app serves" in
`src/test/consistency.test.tsx`, which the README row fixes.

### Related code and docs

- changes: `src/app/api/github-webhook/route.ts`
- changes: `src/app/api/github-webhook/types.ts`
- changes: `src/app/api/github-webhook/__tests__/route.test.ts`
- changes: `src/lib/tickets.ts`
- changes: `README.md`
- reads: `src/app/api/AGENTS.md`
- reads: `src/lib/github.ts`
- reads: `src/lib/unified.ts`
- reads: `src/lib/env.ts`
- reads: `docs/integrations.md`

### Test

Write first, in `src/app/api/github-webhook/__tests__/route.test.ts`: "stores a signed issue and logs its lag" posts a
signed `issues` `edited` delivery and expects 200, the row in `listTickets`, and one `webhook` lag in `ticket_events`;
"refuses a wrong signature" expects 401; "deletes a deleted issue", "accepts labels as names and as objects", "ignores
another event or repository" (204) and "refuses a malformed body" (400). They fail today because the route doesn't
exist.

## F84: Map WorkBot's requests and the contacts on each sync

### Goal

The copy holds every ticket WorkBot knows, its own requests included, and the contacts table fills itself: each sync
maps the requests through `fromRequest`, and the senders of stored documents and the assignees of tickets through
`fromDocument` and `fromLogin`. It works without a ticketing system too. Part of WB-157: Sync and reconcile with lag
logged.

### Acceptance criteria

- [ ] `src/lib/documents.ts` exports `documentRecords(limit = 1000)`: each stored document's `kind`, its record (`data`) and its `request_id`, newest first, parsed with Zod.
- [ ] The function in `src/inngest/sync-tickets.ts` runs 2 more steps on every run, before the pull or the reconcile, and also when no ticketing system is set: `requests` (`listRequests()` through `fromRequest`, then `upsertTickets`) and `contacts` (`fromDocument(kind, data, "workbot")` for each document record, and `fromLogin(source, assignee)` for each ticket's assignee, then `upsertContacts`). Each returns its count.
- [ ] Without a ticketing system the run returns the 2 counts and doesn't pull; with one, it also pulls or reconciles as now.
- [ ] The tests below pass, and `npm run check` passes.

### Constraints

Change only the files below. Don't change `src/lib/tickets.ts`, `src/lib/contacts.ts` or `src/lib/unified.ts`; use
what they export. A request has no edit time, so its lag is not logged. Mock `@/lib/github`, `@/lib/tickets`,
`@/lib/requests`, `@/lib/documents` and `@/lib/contacts` in the Inngest test as it mocks them now; PGlite for
`documentRecords`. No network.

### Related code and docs

- changes: `src/inngest/sync-tickets.ts`
- changes: `src/inngest/__tests__/sync-tickets.test.ts`
- changes: `src/lib/documents.ts`
- changes: `src/lib/__tests__/documents.test.ts`
- reads: `src/lib/unified.ts`
- reads: `src/lib/contacts.ts`
- reads: `src/lib/tickets.ts`
- reads: `src/lib/requests.ts`
- reads: `src/AGENTS.md`

### Test

Write first, in `src/inngest/__tests__/sync-tickets.test.ts`: "maps the requests and the contacts, even without a
ticketing system" expects `upsertTickets` called with the mapped requests and `upsertContacts` with a document's sender
and a ticket's assignee, and no pull. In `src/lib/__tests__/documents.test.ts`: "documentRecords lists each stored
record with its kind". They fail today because the sync only pulls, and `documentRecords` doesn't exist.

## F85: Show the copy's lag and the cache on the tickets page

### Goal

`/admin/tickets` says how fresh the copy is instead of leaving it to a guess: the copy's size, the median lag by webhook
beside the pull's, what reconciliation fixed in the last day, and how the page cache is doing; and a person can run the
reconciliation now. Part of WB-160: Add Reconcile now and the lag cards to /admin/tickets.

### Acceptance criteria

- [ ] Under the repository card, 4 cards read `lagSummary(24)` and `cacheSummary()`: **Copy** (the size), **Lag** (the webhook's and the pull's median, as `1.2 s`, `4 min` or `2 h`; `none yet` when null), **Reconciliation, last day** (`missed` and `gone`) and **Page cache** (reads, hit rate as a percentage, median age served). The cache card shows even without a repository.
- [ ] A **Reconcile now** button beside **Sync now** calls a new Server Action `reconcileNow` in `actions.ts`: it runs `reconcileTickets` as `syncNow` runs `pullTickets`, shares its hourly limit, never throws, and answers `Fixed 1 missed and 2 gone.` or the failure. The form may become one component used for both buttons.
- [ ] The tests below pass, and `npm run check` passes.

### Constraints

Change only the files below. Keep the page a Server Component that calls `await connection()` first; the button stays
in the small client form. Don't change `src/lib/tickets.ts` or `src/lib/cache.ts`; use what they export. Follow the
design in `docs/design/keep-the-ticket-copy-fresh-by-3-paths-and-measure-the-lag.html`. No network; mock
`@/lib/github` and the MCP in the tests.

### Related code and docs

- changes: `src/app/admin/tickets/page.tsx`
- changes: `src/app/admin/tickets/actions.ts`
- changes: `src/app/admin/tickets/sync-form.tsx`
- changes: `src/app/admin/tickets/__tests__/actions.test.ts`
- changes: `src/app/admin/tickets/__tests__/page.test.tsx`
- reads: `src/lib/tickets.ts`
- reads: `src/lib/cache.ts`
- reads: `src/app/admin/evals/__tests__/page.test.tsx`
- reads: `docs/design/keep-the-ticket-copy-fresh-by-3-paths-and-measure-the-lag.html`
- reads: `src/AGENTS.md`

### Test

Write first, in `src/app/admin/tickets/__tests__/page.test.tsx`: "shows the medians and what reconciliation fixed"
seeds `ticket_events` with 2 `webhook` lags (1 s, 3 s), one `pull` lag (4 min), 1 `missed` and 1 `gone`, renders the
page and expects `2 s`, `4 min`, `1 missed` and `1 gone`. In `actions.test.ts`: "reconcile now reports what it fixed".
They fail today because the page has no such cards and `reconcileNow` doesn't exist.
