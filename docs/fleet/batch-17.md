# Fleet batch 17

Day 30, wave 2: F95 (#464), F97 (#462) and F98 (#463) each went to a person. F95 and F97 were rejected twice; each
retry session fixed the review but committed nothing, so a person committed its work. F98's CI failed on a test the brief
didn't list (the Inngest function count). A person merged all 3; none was reverted. F96 stopped at once: its new page
needed a README row its brief didn't allow, so it was rewritten and queued again in the next wave.

## F95: Force row-level security on every table as workbot_app

### Goal

Every table gets a `tenant` column and a forced row-level security policy, and the app queries as `workbot_app`, a role
that owns nothing and bypasses nothing. A query that forgets its filter then still sees only its customer's rows: the
database decides, not the code. Part of WB-180: Force row-level security on every table as workbot_app.

### Acceptance criteria

- [ ] At its end, `SCHEMA` in `src/lib/schema.ts` creates the role `workbot_app` if missing (`NOLOGIN`, no `BYPASSRLS`),
      makes the current user a member of it, and grants it `SELECT, INSERT, UPDATE, DELETE` on every table and `USAGE`
      on every sequence of the current schema.
- [ ] One `DO` block loops over every table of the current schema, generated entity tables included, so a table added
      later is covered without code: it adds `tenant text NOT NULL DEFAULT current_setting('app.tenant', true)` when
      missing, `ENABLE` and `FORCE ROW LEVEL SECURITY`, and one policy `tenant_only` (dropped and created again)
      `USING` and `WITH CHECK` `tenant = current_setting('app.tenant', true)`.
- [ ] `src/lib/db.ts` sets `app.tenant` to `config.customer` before applying the schema, so rows that exist get the
      deployment's tenant, and runs every `query` as `workbot_app` with that tenant. postgres.js: each query runs in a
      transaction that starts with `set_config('role', 'workbot_app', true)` and `set_config('app.tenant', $1, true)`,
      which works through a connection pooler. PGlite: the owner applies the schema, then steps down with `SET ROLE`
      on its one connection, and steps back up (`RESET ROLE`) before the schema applies again in dev.
- [ ] Tests in `src/lib/__tests__/tenancy.test.ts`: 2 tenants on one database read only their own rows; a write naming
      the other tenant is refused; a connection with no tenant reads nothing and writes nothing; `workbot_app` owns no
      table and is neither superuser nor `BYPASSRLS`; every table has row security forced; the schema applies twice.
- [ ] The whole suite passes with the app querying as `workbot_app`. `npm run check` passes.

### Constraints

Don't change the natural keys or any `ON CONFLICT` (the next task does). Don't change `src/lib/auth.ts`,
`src/lib/tracing.ts` or any other module's queries: they must work unchanged, because the default fills `tenant`. Change
only the files below. Production runs on Neon: don't rely on startup options a pooler may refuse; a person checks the
live database after the merge.

### Related code and docs

- changes: `src/lib/schema.ts`
- changes: `src/lib/db.ts`
- changes: `src/lib/__tests__/tenancy.test.ts`
- changes: `src/lib/__tests__/db.test.ts`
- changes: `src/lib/__tests__/tracing.test.ts`
- changes: `src/mcp/__tests__/database.test.ts`
- reads: `src/lib/config.ts`
- reads: `src/lib/entities/tables.ts`
- reads: `src/mcp/database.ts`

### Test

Write first, in `src/lib/__tests__/tenancy.test.ts`: on one PGlite, apply `SCHEMA` as the owner, then as `workbot_app`
with `app.tenant` set to `a` insert a note, switch to `b`, and expect "b reads none of a's notes" (0 rows), "b may not
write a row for a" (an insert with `tenant = 'a'` throws), and "no tenant reads nothing". They fail today because no
table has a `tenant` column or a policy.

## F97: Redact personal data in trace errors before storing

### Goal

A trace's error is stored for weeks, so it must not keep a person's email, phone or card number. `src/lib/redact.ts`
replaces them with labels, and the trace is redacted before it is saved. Part of WB-192: Redact personal data in trace
errors before storing.

### Acceptance criteria

- [ ] `src/lib/redact.ts` exports `redact(text)`, which replaces emails with `[email]`, phone numbers (7 or more digits,
      with spaces, dots, dashes, parentheses or a leading `+`) with `[phone]`, card numbers of 13 to 19 digits that pass
      the Luhn check with `[card]`, US Social Security numbers (`123-45-6789`) with `[ssn]`, and recognized keys and
      tokens (`sk-ant-…`, `sk-…`, `ghp_…`, `github_pat_…`, `wb_…`, `Bearer …`) with `[secret]`.
- [ ] A digit run that fails the Luhn check is not a card: an order number stays.
- [ ] `src/lib/tracing.ts` stores `redact(call.error)`, so no trace's error holds personal data.
- [ ] A test per kind, a test that a non-Luhn number stays, and a test that a stored trace's error holds only the
      labels. `npm run check` passes.

### Constraints

Keep `errorName` as it is; redact whatever error text is stored. No new package. Change only the files below.

### Related code and docs

- changes: `src/lib/redact.ts`
- changes: `src/lib/__tests__/redact.test.ts`
- changes: `src/lib/tracing.ts`
- reads: `src/lib/__tests__/tracing.test.ts`

### Test

Write first, in `src/lib/__tests__/redact.test.ts`: "labels an email, a phone, a card and a key" expects
`redact("ana@x.com, +1 415 555 0100, 4111 1111 1111 1111, sk-ant-abc123")` to be
`"[email], [phone], [card], [secret]"`, and "keeps an order number that is no card". It fails today because
`src/lib/redact.ts` doesn't exist.

## F98: Delete expired data nightly by configured windows

### Goal

How long WorkBot keeps each kind of row becomes configuration that a customer's contract can shorten, and a nightly
Inngest job deletes what is older. Part of WB-193: Delete expired data nightly by configured windows.

### Acceptance criteria

- [ ] `content/defaults.json` gets `retention`: `{ "tracesDays": 90, "measurementsDays": 30, "documentBytesDays": 30 }`,
      and `Settings` in `src/lib/settings.ts` requires it (positive integers). A customer's `settings.retention` may
      only shorten a window: a longer one is refused when the file loads, with the field's name.
- [ ] `src/inngest/retention.ts` runs at 03:30 UTC (and on a `retention/requested` event): it deletes traces older than
      `tracesDays`, `ticket_events` older than `measurementsDays`, sessions past their `expires_at`, and empties the
      `bytes` of each `inbox` document whose run ended more than `documentBytesDays` ago, keeping its row and extracted
      record. It returns the counts, `{ traces, measurements, sessions, documents }`.
- [ ] It is registered in `src/app/api/inngest/route.ts`.
- [ ] Tests: old rows go, new rows stay, a document keeps its record without its bytes, and a second run deletes nothing.
      `npm run check` passes.
- [ ] `README.md` and `src/AGENTS.md` name the job and the windows.

### Constraints

Don't change `src/lib/schema.ts`: empty the bytes (`'\x'::bytea`), don't drop the column. Read `src/lib/inbox.ts` for the
statuses that mean a run ended. Follow the shape of `src/inngest/watch.ts` and its test. Change only the files below.

### Related code and docs

- changes: `content/defaults.json`
- changes: `src/lib/settings.ts`
- changes: `src/lib/__tests__/settings.test.ts`
- changes: `src/inngest/retention.ts`
- changes: `src/inngest/events.ts`
- changes: `src/inngest/__tests__/retention.test.ts`
- changes: `src/app/api/inngest/route.ts`
- changes: `README.md`
- changes: `src/AGENTS.md`
- reads: `src/inngest/watch.ts`
- reads: `src/inngest/__tests__/watch.test.ts`
- reads: `src/lib/inbox.ts`
- reads: `src/lib/customer.ts`

### Test

Write first, in `src/inngest/__tests__/retention.test.ts`: "deletes what is past its window and keeps the rest" inserts
a trace 91 days old and one 1 day old, a session that expired and one that hasn't, and an inbox document finished 31 days
ago, runs the job, and expects counts `{ traces: 1, measurements: 0, sessions: 1, documents: 1 }`, the new rows kept and
the document's record intact; "a second run deletes nothing". It fails today because the job doesn't exist.
