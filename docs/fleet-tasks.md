# Fleet tasks

The open batch: small tasks for the agent fleet, written with `/brief` or `/linear-fleet` (one Linear ticket split into
tasks). `node scripts/fleet.mjs file docs/fleet-tasks.md` files each one as a GitHub issue labeled `fleet`. Numbers go
on from the batches in `docs/fleet/`, so a new task never shares a title with a filed one; a finished batch moves there.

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
