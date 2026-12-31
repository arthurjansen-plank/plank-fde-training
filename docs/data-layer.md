# The data layer

How the records WorkBot reads from other systems become one shape, how fresh each copy is, what the rule table cleans
before a model sees a record, and what the page cache saves. Day 28 built it (D22). Every number below names the run
behind it; what is not built is at the end.

## One shape per kind of record

Every source maps onto one of 2 shapes in `src/lib/unified.ts` before anything is stored. The tools, the rules and the
dashboard read only these shapes, so a second source adds a mapper, not a second set of tools.

| Shape     | Sources                                                                                                  | Id                                                           | Kept whole                   |
| --------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ---------------------------- |
| `Ticket`  | A GitHub issue (`fromIssue`: listed or by webhook), a WorkBot request (`fromRequest`)                    | `github:<owner>/<repo>#<n>`, `workbot:<request id>`          | `raw`: the provider's record |
| `Contact` | A ticket's assignee (`fromLogin`), an invoice's vendor, an email's or a letter's sender (`fromDocument`) | `login:<source>:<login>`, `email:<address>` or `name:<name>` | `raw`: the document's record |

- The same issue, listed or delivered by a webhook, is one row: both go through `fromIssue`, and an older copy than the
  row's (`updated_at`) changes nothing.
- A sender seen twice is one contact, keyed by the lower-cased email; a login and a sender never merge.
- Tables: `tickets` (with `team`, `team_rule`, `raw`, `received_at`), `contacts` and `ticket_events`.

## 3 paths keep the copy fresh

| Path      | When                                                | Code                                  | Lag logged as                |
| --------- | --------------------------------------------------- | ------------------------------------- | ---------------------------- |
| Pull      | Every 15 minutes (`sync-tickets`), and **Sync now** | `pullTickets` in `src/lib/tickets.ts` | `pull` `lag`                 |
| Webhook   | When GitHub posts an `issues` delivery              | `POST /api/github-webhook`            | `webhook` `lag`              |
| Reconcile | At 03:00 UTC, and **Reconcile now**                 | `reconcileTickets`                    | `reconcile` `missed`, `gone` |

A lag is the time from the issue's last change on GitHub to its row in the copy. The first pull of a repository (the
backfill) logs no lag. Reconciliation reads every issue: one newer than its row is `missed` and upserted, a row whose
issue is gone is `gone` and deleted. At 03:00 and on either request the sync also maps WorkBot's requests into the copy
and the people into `contacts`.

**Measured** (live check, 2026-12-29 18:08 to 18:22 UTC, `arthurjansen-plank/workbot-tickets`, `npm run dev`):

| Path      | The change                                                                 | Logged                           | What the number means                                                                                    |
| --------- | -------------------------------------------------------------------------- | -------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Pull      | Issue #1's body edited, then **Sync now**                                  | `pull` lag 10.2 s                | The time to press the button; on the schedule a change waits up to 15 minutes, 7.5 on average            |
| Webhook   | Issue #2's body edited, then a signed copy posted to `/api/github-webhook` | `webhook` lag 13.4 min (802.6 s) | Almost all of it is the wait before the post was run by hand: localhost has no public address for GitHub |
| Reconcile | Issue #1 edited again without a sync, then **Reconcile now**               | 1 `missed`, 8.2 s behind         | Found and fixed the change the pulls hadn't fetched yet                                                  |

The dashboard (`/admin/tickets`) showed each of them: the copy's size (2), the median lag by webhook (13 min) beside the
pull's (10.2 s), and reconciliation's last day (1 missed, 0 gone). A real webhook delivery's lag is not measured yet:
it needs a public address (below).

## Rules before the model

6 ordered rules, written in the rule language (`docs/config.md`): the product's 3 in `content/rules.rules`, then the
customer's routing rules in `content/customers/<id>.rules`. `src/lib/rules.ts` parses both when it loads (a typo with
its line and column, a duplicate id or a team missing from the customer's file stops it) and `applyRules(on, record)` returns the record and each change. A rule
that changes nothing writes no change.

| Rule                   | On      | Does                                                         | Applied in                              |
| ---------------------- | ------- | ------------------------------------------------------------ | --------------------------------------- |
| `contact-phone`        | contact | A phone in E.164 (`(555) 123-4567` → `+15551234567`)         | `fromDocument`; `find_contact`'s search |
| `contact-company`      | contact | A company from the email's domain, not for personal domains  | `fromDocument`                          |
| `route-finance`        | ticket  | Team `finance` for invoice, payment, refund or billing words | `fromIssue`, stored with `team_rule`    |
| `route-support`        | ticket  | Team `support` for broken, error, bug, crash or outage       | `fromIssue`                             |
| `route-operations`     | ticket  | Team `operations` for order, delivery, shipping or stock     | `fromIssue`                             |
| `invoice-finance-lead` | invoice | Flags a total over 5,000 for `finance_lead`                  | The approval workflow's `extract` step  |

A flagged invoice waits in the inbox with `total` in its review list, and the request to check it goes to the finance
lead. A document's sender can only fill a contact's blank details, never change known ones: anyone can upload a
document that claims to come from anyone.

## The page cache

`cached(key, maxAgeMs, fetch)` in `src/lib/cache.ts` keeps a value per caller and key (500 at most) and logs each read
as a hit, stale or miss with its age (the last 1,000). A stale read returns the old value at once and fetches the new
one behind it. `read_url` keeps a page for an hour and starts its answer `As of HH:MM UTC:`, adding the date when the
page is from another day.

**Measured** (a script calling `read_url`, 2026-12-29 18:23 UTC, 2 public pages, 3 reads each): each first read
fetched in 92 to 99 ms; the 4 repeat reads were hits, answered in under 1 ms. `cacheSummary()`: 6 reads, 4 hits, 2
misses, hit rate 67%. The dashboard's **Page cache** card shows the same summary for the server it runs on.

## What is not built

- **Deals and a second provider:** there is no CRM and no account with one, so the threshold rule flags invoices, and
  every ticket comes from GitHub or WorkBot itself.
- **Webhook deliveries from GitHub:** a laptop has no public address, so the live check signed and posted a copy of a
  real issue. GitHub's own delivery, and its lag, wait for a deployed URL and the hook's secret set there.
- **An alert on a stale copy:** the dashboard shows the lag; nothing warns when it grows.
- **Cache ages per field:** ages are per source (a page), as in the reference run.
- **The dashboard counts every source:** after `GITHUB_REPO` changes, the old repository's rows still count in the
  Copy card and the lag figures; `lagSummary` isn't filtered by source.
- **A change log per record:** a ticket keeps the rule that set its team (`team_rule`); the other rules' changes are
  returned by `applyRules` but not stored with the record.
