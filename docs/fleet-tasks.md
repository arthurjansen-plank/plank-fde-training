# Fleet tasks

The open batch: small tasks for the agent fleet, written with `/brief` or `/linear-fleet` (one Linear ticket split into
tasks). `node scripts/fleet.mjs file docs/fleet-tasks.md` files each one as a GitHub issue labeled `fleet`. Numbers go
on from the batches in `docs/fleet/`, so a new task never shares a title with a filed one; a finished batch moves there.

## F76: Map every ticket onto one shape and migrate the table

### Goal

Every source maps onto one `Ticket` shape in `src/lib/unified.ts`, with the provider's record kept whole in `raw`, so
the tools and rules are written once for every source. The `tickets` table gets the new columns and its rows are
re-keyed under their source, once. Part of WB-154: Add the unified ticket shape and migrate Day 27's table.

### Acceptance criteria

- [ ] `src/lib/unified.ts` exports `Ticket` (Zod: `id`, `source`, `number` integer or null, `title`, `body`, `state`, `assignee`, `labels`, `link`, `team` and `teamRule` string or null, `raw`, `updatedAt`, `receivedAt`).
- [ ] `fromIssue(source, issue)` takes an issue as `list_issues` returns it and as a GitHub `issues` webhook's `issue` carries it (labels as names or as objects, the assignee as a login or an object), and both give equal tickets; the id is `github:<owner>/<repo>#<number>`. Move the issue schema (`GithubIssue`, `named`, the size caps) from `src/lib/tickets.ts` here.
- [ ] `fromRequest(request)` maps a `WorkRequest` (`src/lib/request-model.ts`) to a ticket: id `workbot:<request id>`, source `workbot`, number null, the request's team, the request kept in `raw`.
- [ ] `upsertTickets(tickets)` writes many tickets in one statement; a ticket older than the stored row (`updated_at`) leaves the row unchanged.
- [ ] `src/lib/schema.ts` adds `team`, `team_rule`, `raw` (jsonb, default `{}`) and `received_at` (default now) to `tickets`, lets `number` be null, and prefixes old ids with `github:`; running the schema twice is not an error and doesn't prefix twice.
- [ ] `pullTickets`, `listTickets` and `findTickets` in `src/lib/tickets.ts` write and read through the unified shape (`Ticket` comes from `unified.ts`); `find_ticket`'s output doesn't change.
- [ ] The tests below pass, and `npm run check` passes.

### Constraints

Change only the files below. Keep `source` as it is today (`owner/repo` for GitHub), so `lastSync`, `/admin/tickets`
and `find_ticket` keep working. No new table. SQL values go in `$1, $2` params, and every row read is parsed with Zod.
No network: the tests use PGlite and the fake GitHub in `tickets.test.ts`.

### Related code and docs

- changes: `src/lib/unified.ts`
- changes: `src/lib/__tests__/unified.test.ts`
- changes: `src/lib/schema.ts`
- changes: `src/lib/tickets.ts`
- changes: `src/lib/__tests__/tickets.test.ts`
- reads: `src/lib/request-model.ts`
- reads: `src/lib/github.ts`
- reads: `src/app/admin/tickets/page.tsx`
- reads: `src/lib/db.ts`
- reads: `src/AGENTS.md`

### Test

Write first, in `src/lib/__tests__/unified.test.ts`: "a listed issue and a webhook issue give equal tickets" expects
`fromIssue` on the 2 shapes of issue 7 to be deep-equal apart from `raw` and `receivedAt`. "maps a request with its
team" expects `fromRequest` to give `workbot:<id>` and the request's team. "an older version is dropped" upserts issue 7
at 10:00, then at 09:00, and expects the 10:00 title. "the migration runs twice" runs the schema twice over a row
`acme/app#7` and expects the id `github:acme/app#7`. They fail today because `src/lib/unified.ts` doesn't exist.

## F77: Write the rule table and its engine

### Goal

Anything with a right answer is decided by an ordered rule before the model sees the record, and every change a rule
makes is returned beside the record, so it can be stored with it. Part of WB-161: Write the rule table and its engine.

### Acceptance criteria

- [ ] `content/rules.json` holds 6 rules, each with a unique `id` and an `on` (`contact`, `ticket` or `invoice`): a contact's `phone` to E.164 (default country code `1`); a contact's `company` from its email's domain when it has none, except personal domains (gmail.com, outlook.com, hotmail.com, yahoo.com, icloud.com); 3 routing rules, in this order, that set a ticket's `team` from words in its title or body (`finance`: invoice, payment, refund, billing; `support`: broken, error, bug, crash, outage; `operations`: order, delivery, shipping, stock); and an invoice whose `total` is over 5000 flagged `finance_lead`.
- [ ] `src/lib/rules.ts` parses the file with Zod (a discriminated union on the rule's kind) when it loads, and refuses a duplicate id or a team that isn't a team id in `content/customer.json` (through `customer` from `@/lib/customer`), naming the rule.
- [ ] `applyRules(on, record)` runs the rules for `on` in file order and returns `{ record, changes }`, each change `{ rule, field, from, to }`. A routing rule sets `team` and `teamRule` (the rule's id); the first match wins, and a ticket that already has a team is left alone. A rule that changes nothing adds no change. The input record is not mutated.
- [ ] The tests below pass, and `npm run check` passes.

### Constraints

Change only the files below. No new package: write the phone rule by hand (keep a leading `+`, drop everything but
digits, add the default country code to 10 digits; a number it can't read is left as it is, with no change). The
engine works on plain records (`Record<string, unknown>` with the fields it reads), so it doesn't depend on the ticket
or contact modules. Offline; no model.

### Related code and docs

- changes: `content/rules.json`
- changes: `src/lib/rules.ts`
- changes: `src/lib/__tests__/rules.test.ts`
- reads: `src/lib/customer.ts`
- reads: `content/customer.json`
- reads: `src/lib/document-model.ts`
- reads: `src/AGENTS.md`

### Test

Write first, in `src/lib/__tests__/rules.test.ts`: "normalizes a phone" expects `(555) 010-2030` to become
`+15550102030`; "takes the company from the email's domain" and "leaves a gmail address alone"; "routes by the first
matching rule" expects a title with both "refund" and "error" to go to `finance` with that rule's id; "leaves a routed
ticket alone"; "flags an invoice over 5,000"; "a rule that changes nothing adds no change"; "refuses a duplicate id"
and "refuses an unknown team" on rule lists passed to the parser. They fail today because `src/lib/rules.ts` doesn't
exist.

## F78: Cache public pages with a stated age

### Goal

A per-tenant cache with stale-while-revalidate saves repeat reads of public pages, and `read_url` says how old its page
is, so the model and the person both know. Part of WB-163: Cache public pages with a stated age.

### Acceptance criteria

- [ ] `src/lib/cache.ts` exports `cached(key, maxAgeMs, fetch, { now? })`, keyed by the current tenant and the key. A miss fetches and stores; a read within `maxAgeMs` is a hit; an older one is stale: it returns the old value at once and starts one replacement in the background (a second stale read while it runs doesn't start another; a failed replacement keeps the old value).
- [ ] Each read is logged as `hit`, `stale` or `miss`, with the age of the value it served; `cacheSummary()` returns the reads, the hit rate (hits and stale reads over all reads) and the median age served, over the last 1,000 reads.
- [ ] `src/lib/tracing.ts` exports `currentTenant()`: the tenant of the `withTrace` around the call, or `none`.
- [ ] `read_url` in `src/lib/tools.ts` keeps a page for an hour and starts its answer with `As of HH:MM UTC:` (when the page was fetched); a page read twice is fetched once.
- [ ] The tests below pass, and `npm run check` passes.

### Constraints

Change only the files below. The cache lives in memory (a `Map`), capped at 500 entries (the oldest goes first): no
table. Only successful reads are stored; an error is never cached. Keep `read_url`'s guards: it still reads through
`readPage` in `@/lib/web`. No network in the tests: pass a fake fetch and a `now`.

### Related code and docs

- changes: `src/lib/cache.ts`
- changes: `src/lib/__tests__/cache.test.ts`
- changes: `src/lib/tracing.ts`
- changes: `src/lib/tools.ts`
- changes: `src/lib/__tests__/tools.test.ts`
- reads: `src/lib/web.ts`
- reads: `src/AGENTS.md`

### Test

Write first, in `src/lib/__tests__/cache.test.ts`: "a miss, a hit, a stale read, then the new value" expects the fetch
called once, then not, then the old value with a second fetch started, then the new value as a hit; "a failed
replacement keeps the old value"; "keys by tenant" expects 2 tenants to fetch separately; "summarizes the reads"
expects the counts, the hit rate and the median age. In `tools.test.ts`, "read_url states the page's age and reads it
once" expects `As of` first and one fetch for 2 calls. They fail today because `src/lib/cache.ts` doesn't exist.

## F79: Add contacts from logins and documents, and find_contact

### Goal

People who appear in the data become one `Contact` shape, one row per person, so the chat can find who sent an invoice
or an email. A sender seen twice is one row, keyed by its lower-cased email, and a login never merges with a sender.
Part of WB-155: Add contacts from logins and documents, and find_contact.

### Acceptance criteria

- [ ] `src/lib/unified.ts` exports `Contact` (Zod: `id`, `kind` `login` or `person`, `name`, `email` lower-cased, `phone`, `company`, each string or null, `source`, `raw`, `seenAt`).
- [ ] `fromLogin(source, login)` gives a `login` contact with id `login:<source>:<login>` and no email.
- [ ] `fromDocument(kind, record, source)` maps an invoice's vendor (`vendor`, and the new `vendor_email` and `vendor_phone`), an email's `from` (`Name <address>`, or either one alone) and a letter's `from`; a job posting, or a record with neither a name nor an email, gives null. A person's id is `email:<address>` when there is an email, else `name:<lower-cased name>`.
- [ ] The invoice schema in `src/lib/document-model.ts` gets `vendor_email` and `vendor_phone`, both nullable, each with a `describe()`.
- [ ] `src/lib/schema.ts` adds a `contacts` table; `upsertContacts(contacts)` in `src/lib/contacts.ts` writes many in one statement, and a field the new copy lacks (null) keeps the stored value.
- [ ] `findContacts(words)` searches name, email, company and phone; `contactTools()` in the same file gives `find_contact` (`words`), up to 10 contacts, or a sentence when none match. `employeeTools` in `src/lib/tools.ts` adds it last; the public web chat doesn't get it (`PRIVATE_TOOLS` in `src/lib/web-chat.ts` is only for writes, so it is enough that `customerTools` doesn't add it).
- [ ] The database MCP tests list the new table.
- [ ] The tests below pass, and `npm run check` passes.

### Constraints

Change only the files below. Don't apply the rules yet (a later task does). Keep every existing invoice field and
description as it is: the extraction eval must score the same. SQL values in `$1, $2` params, every row parsed with Zod.
No network; PGlite in the tests.

### Related code and docs

- changes: `src/lib/unified.ts`
- changes: `src/lib/__tests__/unified.test.ts`
- changes: `src/lib/contacts.ts`
- changes: `src/lib/__tests__/contacts.test.ts`
- changes: `src/lib/schema.ts`
- changes: `src/lib/document-model.ts`
- changes: `src/lib/tools.ts`
- changes: `src/lib/__tests__/tools.test.ts`
- changes: `src/mcp/__tests__/database.test.ts`
- reads: `src/lib/tickets.ts`
- reads: `src/lib/web-chat.ts`
- reads: `src/AGENTS.md`

### Test

Write first, in `src/lib/__tests__/unified.test.ts`: "maps a document of each kind, or none" expects a contact from an
invoice, an email and a letter, and null from a job posting. In `src/lib/__tests__/contacts.test.ts`: "a sender seen
twice is one row" upserts `Ana <ANA@Acme.com>` from 2 emails and expects one row, `email:ana@acme.com`; "a login and a
sender never merge" expects 2 rows for a login `ana` and the sender `ana@acme.com`; "find_contact finds by words". They
fail today because `Contact` and `src/lib/contacts.ts` don't exist.
