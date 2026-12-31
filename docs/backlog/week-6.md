# Week 6: days 26 to 30

The WorkBot tickets of course days 26 to 30. The index and the rules are in [README.md](README.md).

### Day 26: architecture audit and 2 migrations (3 of 3 done)

| ID                                                                  | Title                                             | Status | Size  | Figma | PRs                                                                                                                                                                                                                             |
| ------------------------------------------------------------------- | ------------------------------------------------- | ------ | ----- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [WB-136](#wb-136-audit-workbot-against-the-architecture-principles) | Audit WorkBot against the architecture principles | Done   | split | none  | [#349](https://github.com/arthurjansen-plank/plank-fde-training/pull/349), [#358](https://github.com/arthurjansen-plank/plank-fde-training/pull/358)                                                                            |
| [WB-137](#wb-137-move-the-customer-into-configuration)              | Move the customer into configuration              | Done   | split | none  | [#351](https://github.com/arthurjansen-plank/plank-fde-training/pull/351), [#353](https://github.com/arthurjansen-plank/plank-fde-training/pull/353)                                                                            |
| [WB-138](#wb-138-decide-one-agent-or-several-by-an-eval)            | Decide one agent or several by an eval            | Done   | split | none  | [#352](https://github.com/arthurjansen-plank/plank-fde-training/pull/352), [#355](https://github.com/arthurjansen-plank/plank-fde-training/pull/355), [#357](https://github.com/arthurjansen-plank/plank-fde-training/pull/357) |

### Day 27: a ticketing system through the vendor's MCP server (4 of 4 done)

| ID                                                                       | Title                                                  | Status | Size  | Figma                                                                               | PRs              |
| ------------------------------------------------------------------------ | ------------------------------------------------------ | ------ | ----- | ----------------------------------------------------------------------------------- | ---------------- |
| [WB-147](#wb-147-connect-workbot-to-githubs-mcp-server)                  | Connect WorkBot to GitHub's MCP server                 | Done   | M     | none                                                                                | #362, #364, #378 |
| [WB-148](#wb-148-sync-github-issues-into-postgres)                       | Sync GitHub issues into Postgres                       | Done   | M     | [/admin/tickets](https://www.figma.com/design/f1Og57W0Il0KdG7yInJsuj?node-id=131-2) | #367, #371, #372 |
| [WB-149](#wb-149-give-the-chat-3-ticket-tools-that-write-once-per-key)   | Give the chat 3 ticket tools that write once per key   | Done   | split | none                                                                                | #374, #375, #377 |
| [WB-150](#wb-150-compare-the-3-integration-routes-and-record-the-choice) | Compare the 3 integration routes and record the choice | Done   | M     | none                                                                                | #378             |

### Day 28: the data layer under the integrations (5 of 5 done)

| ID                                                                          | Title                                                     | Status | Size  | Figma                                                                               | PRs                    |
| --------------------------------------------------------------------------- | --------------------------------------------------------- | ------ | ----- | ----------------------------------------------------------------------------------- | ---------------------- |
| [WB-153](#wb-153-map-tickets-and-contacts-onto-one-shape)                   | Map tickets and contacts onto one shape                   | Done   | split | none                                                                                | #389, #393             |
| [WB-156](#wb-156-keep-the-ticket-copy-fresh-by-3-paths-and-measure-the-lag) | Keep the ticket copy fresh by 3 paths and measure the lag | Done   | split | [/admin/tickets](https://www.figma.com/design/f1Og57W0Il0KdG7yInJsuj?node-id=135-2) | #403, #407, #408, #411 |
| [WB-159](#wb-159-clean-data-with-a-rule-table-before-the-model)             | Clean data with a rule table before the model             | Done   | split | none                                                                                | #387, #401, #402       |
| [WB-163](#wb-163-cache-public-pages-with-a-stated-age)                      | Cache public pages with a stated age                      | Done   | M     | none                                                                                | #388, #411             |
| [WB-164](#wb-164-write-up-the-data-layer-and-record-the-decision)           | Write up the data layer and record the decision           | Done   | M     | none                                                                                | #413                   |

### Day 29: configuration as the behavior (6 of 6 done)

| ID                                                                     | Title                                                | Status | Size  | Figma | PRs              |
| ---------------------------------------------------------------------- | ---------------------------------------------------- | ------ | ----- | ----- | ---------------- |
| [WB-165](#wb-165-move-per-customer-settings-into-configuration-levels) | Move per-customer settings into configuration levels | Done   | split | none  | #420, #429, #431 |
| [WB-166](#wb-166-write-the-rules-as-a-small-language-with-a-grammar)   | Write the rules as a small language with a grammar   | Done   | split | none  | #415, #421, #427 |
| [WB-168](#wb-168-let-the-model-propose-rules-a-person-approves)        | Let the model propose rules a person approves        | Done   | M     | none  | #437             |
| [WB-167](#wb-167-generate-entities-from-a-short-description)           | Generate entities from a short description           | Done   | split | none  | #422, #428, #430 |
| [WB-169](#wb-169-run-the-check-as-a-cached-task-graph)                 | Run the check as a cached task graph                 | Done   | M     | none  | #432             |
| [WB-170](#wb-170-write-up-config-first-and-record-the-decision)        | Write up config-first and record the decision        | Done   | M     | none  | #436             |

### Day 30: hardening for a security review (0 of 7 done)

| ID                                                                             | Title                                                        | Status | Size  | Figma                                                                                       | PRs |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------ | ------ | ----- | ------------------------------------------------------------------------------------------- | --- |
| [WB-178](#wb-178-separate-each-customers-rows-in-postgres)                     | Separate each customer's rows in Postgres                    | Todo   | split | none                                                                                        |     |
| [WB-182](#wb-182-sign-people-and-services-in-with-keys-and-roles)              | Sign people and services in with keys and roles              | Todo   | split | [/sign-in, /admin/users](https://www.figma.com/design/f1Og57W0Il0KdG7yInJsuj?node-id=136-2) |     |
| [WB-187](#wb-187-check-the-callers-role-inside-every-tool)                     | Check the caller's role inside every tool                    | Todo   | split | none                                                                                        |     |
| [WB-189](#wb-189-seal-integration-tokens-and-redact-personal-data-from-traces) | Seal integration tokens and redact personal data from traces | Todo   | split | [/settings](https://www.figma.com/design/f1Og57W0Il0KdG7yInJsuj?node-id=136-238)            |     |
| [WB-193](#wb-193-delete-expired-data-nightly-by-configured-windows)            | Delete expired data nightly by configured windows            | Todo   | M     | none                                                                                        |     |
| [WB-195](#wb-195-hold-20-planted-injection-attempts-in-an-eval)                | Hold 20 planted injection attempts in an eval                | Todo   | split | none                                                                                        |     |
| [WB-196](#wb-196-write-the-security-note-and-keep-3-end-to-end-tests-in-ci)    | Write the security note and keep 3 end-to-end tests in CI    | Todo   | split | none                                                                                        |     |

## WB-136: Audit WorkBot against the architecture principles

- **Status:** Done
- **Size:** split
- **Day:** 26
- **Type:** Improvement
- **Due:** 2026-12-23
- **Linear:** https://linear.app/demolinearjansen/issue/WB-136/audit-workbot-against-the-architecture-principles
- **Figma:** none
- **PRs:** [#349](https://github.com/arthurjansen-plank/plank-fde-training/pull/349), [#358](https://github.com/arthurjansen-plank/plank-fde-training/pull/358)

Draw WorkBot as it is, score it against the 7 principles with counted costs, and record what the 2 migrations changed and the principles that hold for Weeks 7 and 8.

### Acceptance criteria

- [x] The Mermaid diagram at the top of `docs/architecture.md` shows every deployable, engine, store, queue, layer and external dependency, including the configuration, the site and the MCP servers the coding CLIs use.
- [x] A score table has one row per principle, each with a counted cost ("nothing" included), and it names the 2 largest costs.
- [x] `docs/architecture.md` has the 2 migrations' before and after: lines, prompts, agents, score, cost and time.
- [x] D20 in `brain/architecture/decisions.md` and `brain/architecture/principles.md` (7 principles, a test for each, and the 4 questions).

### Sub-issues

- [x] **WB-139** Draw and score WorkBot against the principles · Size: M · [#349](https://github.com/arthurjansen-plank/plank-fde-training/pull/349)
  - [x] The diagram adds the configuration, the site and the MCP servers.
  - [x] The table counts the files a new customer touches, the files a new request field touches, and the files of the site's configuration.
  - [x] The 2 migrations picked are the 2 largest costs in the table.
- [x] **WB-146** Record the decisions and the principles · Size: M · [#358](https://github.com/arthurjansen-plank/plank-fde-training/pull/358)
  - [x] The audit section has before and after for both migrations, and the comparison's table with the commit it ran at.
  - [x] D20 gives the decision, the evidence, what was kept and its cost, and what reversing it takes.
  - [x] `brain/architecture/principles.md` has the 7 principles, a test for each, and the 4 questions; `brain/README.md` lists it.

**Notes:**

- WB-146 depends on WB-142 and WB-143.

## WB-137: Move the customer into configuration

- **Status:** Done
- **Size:** split
- **Day:** 26
- **Type:** Improvement
- **Due:** 2026-12-23
- **Linear:** https://linear.app/demolinearjansen/issue/WB-137/move-the-customer-into-configuration
- **Figma:** none
- **PRs:** [#351](https://github.com/arthurjansen-plank/plank-fde-training/pull/351), [#353](https://github.com/arthurjansen-plank/plank-fde-training/pull/353)

Today 7 files name the company, so a second customer means editing all 7. What varies by customer moves into one parsed file that the code reads.

### Acceptance criteria

- [x] `grep -rn Fieldstone src cli` finds nothing outside tests and fixtures.
- [x] `npm run eval -- --task all --smoke --runs 1` scores within the noise of the last recorded run.
- [x] A test builds the system prompt for another customer and finds the new name, and not the old one.

### Sub-issues

- [x] **WB-140** Add content/customer.json and its schema · Size: M · [#351](https://github.com/arthurjansen-plank/plank-fde-training/pull/351)
  - [x] `content/customer.json` holds the company's name and what it is, the assistant's name, the teams with what is filed to each, the filing per document kind, and the knowledge sections customers may read.
  - [x] The Zod schema requires unique team ids matching `^[a-z]+$` and a team for every filing rule; tests reject a filing rule with no team and a duplicate team.
  - [x] It exports the parsed `customer` and `teamList`.
- [x] **WB-142** Read the customer from configuration everywhere · Size: M · [#353](https://github.com/arthurjansen-plank/plank-fde-training/pull/353)
  - [x] They read it instead: `systemPromptFor(customer)`, the triage descriptions, the request model's teams, `documents.ts`'s filing, voice, the explainer, the analyst, the researcher, `customerSections` and `eval-generate`.
  - [x] The prompt test for another customer passes; `npm run check` passes.

**Notes:**

- WB-142 depends on WB-140.

## WB-138: Decide one agent or several by an eval

- **Status:** Done
- **Size:** split
- **Day:** 26
- **Type:** Feature
- **Due:** 2026-12-23
- **Linear:** https://linear.app/demolinearjansen/issue/WB-138/decide-one-agent-or-several-by-an-eval
- **Figma:** none
- **PRs:** [#352](https://github.com/arthurjansen-plank/plank-fde-training/pull/352), [#355](https://github.com/arthurjansen-plank/plank-fde-training/pull/355), [#357](https://github.com/arthurjansen-plank/plank-fde-training/pull/357)

The research analyst hands its work to 2 specialist agents, and no eval ever asked for that. Measure it against one agent with the same tools, and keep the design that wins.

### Acceptance criteria

- [x] `npm run compare:agents` scores the golden answer cases on 3 designs (the analyst with its specialists, one agent on the large model, one agent on the small), each with score, dollars and seconds per question, and the detectable change.
- [x] A decision rule written before the run, applied to the table.
- [x] If one agent wins: `investigate` is one agent, its tests are 5 scripted cases, and the live test passes for under $0.30 on the small model.

### Sub-issues

- [x] **WB-141** Write the agent comparison script · Size: M · [#352](https://github.com/arthurjansen-plank/plank-fde-training/pull/352)
  - [x] `npm run compare:agents` prints score, dollars and seconds per question, the means, and 1.96·sd·√(2/n).
  - [x] Its pure parts (the table and the detectable change) are tested offline.
- [x] **WB-143** Run the comparison and apply the rule · Size: S · [#355](https://github.com/arthurjansen-plank/plank-fde-training/pull/355)
  - [x] The decision rule is written down before the run.
  - [x] The table, its commit and the chosen design are recorded.
- [x] **WB-144** Make investigate one agent · Size: M · [#357](https://github.com/arthurjansen-plank/plank-fde-training/pull/357)
  - [x] The log has no agent column, and the cost has no per-agent breakdown.
  - [x] The tests are 5 scripted cases: a search that saves and reports, the browser's fallback to the page's text, a retry after the browser fails midway, a private address refused, and the limits.
  - [x] The live test asks one question that needs the vendor onboarding policy and a public store page, and passes for under $0.30 on the small model.
- [x] **WB-145** Give each caller one research model · Size: S · [#357](https://github.com/arthurjansen-plank/plank-fde-training/pull/357)
  - [x] The routing table's research row is set to the winner, with the measurement as its reason.
  - [x] The comparison script is deleted in the same commit, and its table stays in `docs/architecture.md`.

**Notes:**

- WB-143 depends on WB-141, WB-144 on WB-143, WB-145 on WB-144.
- The course says `pnpm`; this project uses npm.
- If several agents win, WB-144 and WB-145 are cancelled, and D20 records why the delegation stays.

## WB-147: Connect WorkBot to GitHub's MCP server

- **Status:** Done
- **Size:** M
- **Day:** 27
- **Type:** Feature
- **Due:** 2026-12-28
- **Linear:** https://linear.app/demolinearjansen/issue/WB-147/connect-workbot-to-githubs-mcp-server
- **Figma:** none

WorkBot connects to the ticketing system (GitHub issues) through the vendor's own MCP server. A small client lists the server's tools and calls them, and a short script tries the connection before any product code is written. The route for each customer system is decided before any code.

### Acceptance criteria

- [x] `docs/integrations.md` has the route table (each system, its route: Composio, Nango or the vendor's MCP server, what the route needs, measured or from the documentation) and a flow showing the copy, the tools and which arrow carries a write.
- [x] `src/lib/mcp.ts`: `connectMcp(transport)` gives the tools, a call (joins the text parts, throws the server's message on an error) and a close; `remote(url, token, headers)`; `withMcp(connect, fn)` closes even when `fn` throws.
- [x] `src/lib/github.ts`: `githubEnabled()` reads `GITHUB_TOKEN` and `GITHUB_REPO` (in `env.ts` and `.env.example`); `githubConnect()` sends the issues toolset header.
- [x] A test on an in-memory connection to a test server with 2 tools, one that echoes and one that fails.
- [x] The probe script prints a page of real issues with the times to connect, list the tools and read the page; a bad token prints unauthorized.

**Notes:** The owner adds the token and repository to `.env.local`; no agent reads that file.

## WB-148: Sync GitHub issues into Postgres

- **Status:** Done
- **Size:** M
- **Day:** 27
- **Type:** Feature
- **Due:** 2026-12-28
- **Linear:** https://linear.app/demolinearjansen/issue/WB-148/sync-github-issues-into-postgres
- **Figma:** [/admin/tickets](https://www.figma.com/design/f1Og57W0Il0KdG7yInJsuj?node-id=131-2)

A copy of the tickets in Postgres lets the assistant search a table instead of waiting on the vendor, and keeps answering when the token or the vendor fails. Each pull fetches only what changed since the last one.

### Acceptance criteria

- [x] `src/lib/schema.ts` adds `tickets` (one shape: number, title, body, state, assignee, labels, link, `updated_at`, under its source), `syncs` (each source's last pull and count) and `filings`.
- [x] `src/lib/tickets.ts`: `pullTickets` reads the issues a page at a time and upserts each one; the first pull fetches everything, later pulls send the latest `updated_at` stored. Also `listTickets`, `findTickets(words)` and `lastSync`.
- [x] `src/inngest/sync-tickets.ts` runs every 15 minutes and on an event, and does nothing when no repository is configured.
- [x] `/admin/tickets` shows the copy and when it was last pulled, with a Sync now button.
- [x] Tests on a fake GitHub that returns 2 issues a page: the first pull fetches 3 issues over 2 pages; after one is closed, the next pull updates it; a pull with nothing new still records its time.
- [x] Live: `/admin/tickets` shows the repository's issues with their state.

**Notes:** Depends on WB-147.

## WB-149: Give the chat 3 ticket tools that write once per key

- **Status:** Done
- **Size:** split
- **Day:** 27
- **Type:** Feature
- **Due:** 2026-12-28
- **Linear:** https://linear.app/demolinearjansen/issue/WB-149/give-the-chat-3-ticket-tools-that-write-once-per-key
- **Figma:** none

The employee chat gets 3 tools instead of the vendor's 10: `find_ticket`, `file_ticket` and `comment_on_ticket`. Every write takes an idempotency key (the same key again returns the first result) and a dry run that describes the write without making it.

### Acceptance criteria

- [x] In the employee chat, the assistant searches before it files, files once, and reports the number and link.
- [x] The same key again returns the first filing.
- [x] The issue's last line is "Filed by WorkBot (<key>)."

### Sub-issues

- [x] **WB-151** Make every ticket write happen once per key · Size: M
  - [x] Tests: the same key returns the first result; 2 writes with one key at the same time make one ticket; a write that fails before it is made frees its key; a write in flight is reported as such.
  - [x] A claim with no result after 5 minutes, or a write whose response was lost, is first looked up in GitHub by its signature line, and written only when nothing exists under the key; each case has a test.
- [x] **WB-152** Add find, file and comment tools to the chat · Size: M
  - [x] `find_ticket` reads the copy and says so when nothing matches; `file_ticket` and `comment_on_ticket` take a key and a dry run and write through the server; each description says what it does, what it changes and what not to do.
  - [x] Tests: a dry run files nothing, a filing ends with the key line, a comment is made once per key.
  - [x] `src/lib/github.ts` is in the eval workflow's trigger paths; a live test files, repeats, comments and closes its issue.

**Notes:** Depends on WB-148; WB-152 depends on WB-151. Nothing closes, reassigns or deletes a ticket.

## WB-150: Compare the 3 integration routes and record the choice

- **Status:** Done
- **Size:** M
- **Day:** 27
- **Type:** Feature
- **Due:** 2026-12-28
- **Linear:** https://linear.app/demolinearjansen/issue/WB-150/compare-the-3-integration-routes-and-record-the-choice
- **Figma:** none

So the next system picks its route from evidence, not a sales page. GitHub's server is measured; Composio and Nango come from their documentation, labeled as such.

### Acceptance criteria

- [x] `docs/integrations.md`: what was built, the tool table, and the comparison on time to a first working call, per-user sign-in, control over the tool definitions, what breaks when a token expires, coverage and cost, each entry labeled measured, from documentation, or unknown.
- [x] A reader with a token can reproduce the measured column from the document's commands.
- [x] The choice, and what is out of scope with the reason (a CRM through Composio, calendar reminders, a person's own sign-in).
- [x] D21 in `brain/architecture/decisions.md`: the choice, its costs, how to turn it off (unset the token) and how to remove it (revert the code and tables).
- [x] README paragraph, the architecture tools row and data bullet, and `AGENTS.md` updated.

**Notes:** Depends on WB-149. Composio and Nango from documentation unless the owner has accounts.

## WB-153: Map tickets and contacts onto one shape

- **Status:** Done
- **Size:** split
- **Day:** 28
- **Type:** Feature
- **Due:** 2026-12-29
- **Linear:** https://linear.app/demolinearjansen/issue/WB-153/map-tickets-and-contacts-onto-one-shape
- **Figma:** none

Every source maps onto one `Ticket` and one `Contact` shape, and the provider's record stays whole in a raw field. Tools and rules are then written once, for every source.

### Acceptance criteria

- [x] `find_ticket` and `find_contact` read the one shape only.
- [x] The same issue, listed or delivered by a webhook, makes one row.
- [x] A sender seen twice is one contact row, keyed by its lower-cased email.

### Sub-issues

- [x] **WB-154** Add the unified ticket shape and migrate Day 27's table · Size: M
  - [x] A test maps the 2 issue shapes to equal tickets, and maps a request with its team.
  - [x] A version older than the row's is dropped (test); the migration runs twice without error.
- [x] **WB-155** Add contacts from logins and documents, and find_contact · Size: M
  - [x] A test maps a document of each kind, or none; a contact seen twice is one row; a login and a sender never merge.
  - [x] `npm run extract:eval` scores the same as before.

**Notes:** WB-155 depends on WB-154. Day 27 (WB-147 to WB-150) is done.

## WB-156: Keep the ticket copy fresh by 3 paths and measure the lag

- **Status:** Done
- **Size:** split
- **Day:** 28
- **Type:** Feature
- **Due:** 2026-12-29
- **Linear:** https://linear.app/demolinearjansen/issue/WB-156/keep-the-ticket-copy-fresh-by-3-paths-and-measure-the-lag
- **Figma:** [/admin/tickets](https://www.figma.com/design/f1Og57W0Il0KdG7yInJsuj?node-id=135-2)

The copy is kept fresh by a pull, a webhook and a nightly reconciliation, and each path logs how far behind it left the copy. The dashboard shows that, so nobody has to guess how old the copy is.

### Acceptance criteria

- [x] `/admin/tickets` shows the copy's size, the median lag by webhook and by pull, and what reconciliation found in the last day.
- [x] Reconciliation logs `missed` and `gone` for each row it fixes.
- [x] Live: one change per path; the dashboard shows each path's lag (person).

### Sub-issues

- [x] **WB-157** Sync and reconcile with lag logged · Size: M
  - [x] Tests: the steps with and without a ticketing system; on a fake, one issue changed behind the copy's back logs `missed` and one vanished logs `gone`, and its row is dropped.
  - [x] The backfill is not logged as a lag.
- [x] **WB-158** Receive GitHub issue webhooks · Size: M
  - [x] Tests: a good delivery, a deletion, labels as names and as objects → 200; a wrong signature → 401; another event or repository → 204; a malformed body → 400.
  - [x] `GITHUB_WEBHOOK_SECRET` is in `env.ts` and `.env.example`.
- [x] **WB-160** Add Reconcile now and the lag cards to /admin/tickets · Size: S
  - [x] A test on the page with a seeded log shows the medians and the reconciliation count.

**Notes:** Depends on WB-153. WB-158 depends on WB-157, WB-160 on WB-158. Without a public address, the live webhook test signs and posts a copy of a real issue.

## WB-159: Clean data with a rule table before the model

- **Status:** Done
- **Size:** split
- **Day:** 28
- **Type:** Feature
- **Due:** 2026-12-29
- **Linear:** https://linear.app/demolinearjansen/issue/WB-159/clean-data-with-a-rule-table-before-the-model
- **Figma:** none

Anything with a right answer (a phone's format, a company from an email domain, a team from a title's words, an invoice over a threshold) becomes an ordered rule that runs before the model sees the record. Every change a rule makes is stored with the record.

### Acceptance criteria

- [x] The chat finds a contact by a phone typed differently from the document it came from.
- [x] A ticket's row carries its team and the id of the rule that set it.
- [x] An invoice over $5,000 is flagged for the finance lead and joins the inbox's review list.

### Sub-issues

- [x] **WB-161** Write the rule table and its engine · Size: M
  - [x] Parsing refuses a duplicate id or a team missing from `content/customer.json` (test).
  - [x] Tests for each rule alone, for the routing order, for a routed ticket left alone, and for a rule that changes nothing writing no audit entry.
- [x] **WB-162** Apply the rules on every upsert and in find_contact · Size: M
  - [x] Tests: a ticket stored with the team the rules gave it; a flagged invoice in the review list; a phone with brackets and spaces finds the E.164 contact.

**Notes:** WB-162 depends on WB-161 and WB-153. Out of scope: deals (no CRM), so the threshold rule flags invoices.

## WB-163: Cache public pages with a stated age

- **Status:** Done
- **Size:** M
- **Day:** 28
- **Type:** Feature
- **Due:** 2026-12-29
- **Linear:** https://linear.app/demolinearjansen/issue/WB-163/cache-public-pages-with-a-stated-age
- **Figma:** none

A per-tenant cache with stale-while-revalidate saves repeat reads of public pages, and `read_url` says how old its page is, so the model and the reader both know.

### Acceptance criteria

- [x] `src/lib/cache.ts`: `cached(key, maxAgeMs, fetch)` is keyed by tenant and key, and logs each read as hit, stale or miss, with its age.
- [x] A test covers a miss, a fresh hit, a stale read that returns the old value and starts the replacement, then a hit of the new value, and the summary's numbers.
- [x] `read_url` keeps a page for an hour and answers `As of 14:02: …`; a page read twice is a hit the second time.
- [x] `/admin/tickets` has a fourth card with the reads, the hit rate and the median age served.

**Notes:** The card depends on WB-160. Cache ages are per source, not per field, as in the reference run.

## WB-164: Write up the data layer and record the decision

- **Status:** Done
- **Size:** M
- **Day:** 28
- **Type:** Feature
- **Due:** 2026-12-29
- **Linear:** https://linear.app/demolinearjansen/issue/WB-164/write-up-the-data-layer-and-record-the-decision
- **Figma:** none

`docs/data-layer.md` puts the shape, the 3 paths with their measured lags, the rule table and the cache's numbers in one place, and keeps what is built apart from what is not.

### Acceptance criteria

- [x] Each measurement in `docs/data-layer.md` names the run behind it.
- [x] The document lists what is not built: deals and a second provider (no CRM or account), webhook deliveries without a public address, no alert on a stale copy, and cache ages per source rather than per field.
- [x] D22 in `brain/architecture/decisions.md`, plus updates to the README, the data section of `docs/architecture.md` and the conventions in `AGENTS.md`.

**Notes:** Depends on WB-153, WB-156, WB-159 and WB-163.

## WB-165: Move per-customer settings into configuration levels

- **Status:** Done
- **Size:** split
- **Day:** 29
- **Type:** Feature
- **Due:** 2026-12-30
- **Linear:** https://linear.app/demolinearjansen/issue/WB-165/move-per-customer-settings-into-configuration-levels
- **Figma:** none

What a customer might change (routes, the page cache's age, teams, the assistant's name) is read from configuration in one order of precedence, so a second tenant needs a file and no code.

### Acceptance criteria

- [x] `CUSTOMER=harbor-dental npm run build && npm start` serves Harbor Dental's assistant with no change to code.
- [x] Tests cover the precedence level by level (defaults, the customer, `ROUTES`), and a bad route or task fails at startup naming it.
- [x] An end-to-end test in CI onboards a tenant from configuration alone.

### Sub-issues

- [x] **WB-171** Resolve settings from defaults and customer files · Size: M
  - [x] A test per level: a customer's value replaces the default's field by field, and a route from `ROUTES` goes first.
  - [x] A bad route, task or customer file fails at startup, naming the field.
- [x] **WB-174** Pass the teams and the assistant's name from the server · Size: M
  - [x] No file under `src/` writes "WorkBot" as the assistant's name; a test renders the chat with another name.
  - [x] `request-model.ts` imports nothing from `customer.ts`.
- [x] **WB-177** Bring up Harbor Dental from a file alone · Size: S
  - [x] A test run under `CUSTOMER=harbor-dental` checks the name, the teams, the prompt and the overridden route.

**Notes:** WB-174 depends on WB-171, WB-177 on WB-174.

## WB-166: Write the rules as a small language with a grammar

- **Status:** Done
- **Size:** split
- **Day:** 29
- **Type:** Feature
- **Due:** 2026-12-30
- **Linear:** https://linear.app/demolinearjansen/issue/WB-166/write-the-rules-as-a-small-language-with-a-grammar
- **Figma:** none

The Day 28 rule table becomes lines in a small language with a BNF grammar and an Ohm parser. It reads well in a diff, a model can write it, and one parser checks a person's line and a model's.

### Acceptance criteria

- [x] The Day 28 table, printed and parsed, is the same table.
- [x] A line with a typo fails at startup with its line and column.

### Sub-issues

- [x] **WB-172** Parse and print the rule language · Size: M
  - [x] 20 tests: every production, escapes, keywords refused as names, comments, empty text, errors with positions, and the round trip.
- [x] **WB-175** Move the rules into .rules files · Size: S
  - [x] A test parses both files at load, and the engine's tests pass unchanged.

**Notes:** Needs the `ohm-js` package in a setup PR first. WB-175 depends on WB-172 and WB-171.

## WB-168: Let the model propose rules a person approves

- **Status:** Done
- **Size:** M
- **Day:** 29
- **Type:** Feature
- **Due:** 2026-12-30
- **Linear:** https://linear.app/demolinearjansen/issue/WB-168/let-the-model-propose-rules-a-person-approves
- **Figma:** none

`npm run rule "<what the rule should do>"` asks the model for one line in the language. The line is checked by the parser and by a dry run on stored records, and a person approves it into the customer's file, so configuration becomes a safe place for the agent to work.

### Acceptance criteria

- [x] `proposeRule` sends the grammar, the fields, the customer's teams and the rules so far; a line that doesn't parse, repeats an id or names an unknown team goes back to the model once, with the error.
- [x] `dryRun` applies the rule alone to up to 100 stored records of its kind and lists what would change; `--approve` appends the printed line to the customer's file.
- [x] Tests with a scripted model: the retry with the error, the refusal, the dry run on 2 tickets, the file one line longer. This end-to-end test stays in CI.
- [x] A live test asks the real model for a routing rule; the rule parses and routes to the right team.

**Notes:** Depends on WB-166 and WB-165. The live test costs a few cents.

## WB-167: Generate entities from a short description

- **Status:** Done
- **Size:** split
- **Day:** 29
- **Type:** Feature
- **Due:** 2026-12-30
- **Linear:** https://linear.app/demolinearjansen/issue/WB-167/generate-entities-from-a-short-description
- **Figma:** none

A short JSON description of a record (fields, validation, access) generates its table, module, API route, page and test, and the check fails when someone edits a generated file by hand.

### Acceptance criteria

- [x] A second entity, `location`, exists with only a description written.
- [x] Each generated route creates a record and refuses one without a required field, as its generated test says.
- [x] A hand edit to a generated file fails `npm run check`.

### Sub-issues

- [x] **WB-173** Describe and generate an entity · Size: M
  - [x] The description schema refuses no required field, repeated names, and a default outside its options (tests).
  - [x] A test generates a sample description and checks each file's shape.
- [x] **WB-176** Generate vendors and locations, and check the output · Size: M
  - [x] `/admin/vendors` and `/admin/locations` work, and their generated tests run with the rest; this end-to-end test stays in CI.
  - [x] `npm run generate -- --check` fails on a hand edit or an orphan file.

**Notes:** WB-176 depends on WB-173.

## WB-169: Run the check as a cached task graph

- **Status:** Done
- **Size:** M
- **Day:** 29
- **Type:** Improvement
- **Due:** 2026-12-30
- **Linear:** https://linear.app/demolinearjansen/issue/WB-169/run-the-check-as-a-cached-task-graph
- **Figma:** none

`npm run check` runs through Turborepo: tasks in parallel, and tasks whose inputs didn't change restored from cache. The loop stays fast without splitting the repository.

### Acceptance criteria

- [x] `turbo.json` has generate:check, lint, typecheck, test and build, plus the site's tasks, with the build's outputs and the variables each hash includes.
- [x] `npm run check` runs `turbo run …`; CI caches `.turbo` by commit and restores it from the previous run.
- [x] Measured: the cold and warm times. A warm run with nothing changed restores every task.

**Notes:** Depends on WB-167 (the generate:check task). Adds `turbo` in a setup PR.

## WB-170: Write up config-first and record the decision

- **Status:** Done
- **Size:** M
- **Day:** 29
- **Type:** Feature
- **Due:** 2026-12-30
- **Linear:** https://linear.app/demolinearjansen/issue/WB-170/write-up-config-first-and-record-the-decision
- **Figma:** none

`docs/config.md` is a how-to for the next change: a reader can bring up a third tenant, add a rule and add an entity from it alone, and knows what the monorepo move waits for.

### Acceptance criteria

- [x] `docs/config.md` covers the split, the levels, the grammar, the proposal flow, the generator with its counts, the task graph with its timings, and what is not built.
- [x] D23 in `brain/architecture/decisions.md`; the README, the `AGENTS.md` conventions, and the routing and data-layer docs updated where they describe routes in code or JSON rules.

**Notes:** Depends on the other 5 Day 29 tickets.

## WB-178: Separate each customer's rows in Postgres

- **Status:** Todo
- **Size:** split
- **Day:** 30
- **Type:** Feature
- **Due:** 2026-12-31
- **Linear:** https://linear.app/demolinearjansen/issue/WB-178/separate-each-customers-rows-in-postgres
- **Figma:** none

Every table gets a tenant column and a forced row-level security policy, and the app queries as a role that owns nothing, so a query that forgets its filter still sees only its customer's rows.

### Acceptance criteria

- [ ] The suite passes with the app querying as `workbot_app`.
- [ ] Every local row carries the deployment's tenant.
- [ ] Tests: 2 tenants on one database read only their own rows and keep separate copies of one issue number; a cross-tenant write is refused; a connection with no tenant reads and writes nothing; the schema applies twice.

### Sub-issues

- [ ] **WB-179** Rename the traces' and cache's tenant column to caller · Size: S
  - [ ] The code and the schema say `caller`; the migration runs twice without error.
- [ ] **WB-180** Force row-level security on every table as workbot_app · Size: M
  - [ ] `workbot_app` owns no table and bypasses nothing; every table forces its policy.
  - [ ] 2 tenants read only their rows, a cross-tenant write is refused, and no tenant reads nothing.
- [ ] **WB-181** Add the tenant to every natural key and upsert · Size: M
  - [ ] 2 tenants keep separate copies of the same issue number, and the schema applies twice to one database.

**Notes:** WB-180 depends on WB-179, WB-181 on WB-180.

## WB-182: Sign people and services in with keys and roles

- **Status:** Todo
- **Size:** split
- **Day:** 30
- **Type:** Feature
- **Due:** 2026-12-31
- **Linear:** https://linear.app/demolinearjansen/issue/WB-182/sign-people-and-services-in-with-keys-and-roles
- **Figma:** [/sign-in, /admin/users](https://www.figma.com/design/f1Og57W0Il0KdG7yInJsuj?node-id=136-2)

WorkBot has had no sign-in. People and services sign in with hashed, revocable keys, and every page, action and route checks the role (viewer < agent < admin) where the data is read.

### Acceptance criteria

- [ ] A request to an employee page without a session lands on `/sign-in` and returns to the page after it.
- [ ] A viewer's pages offer no action above the viewer role.
- [ ] Keys are shown once and stored as a hash; a second key works beside the first.

### Sub-issues

- [ ] **WB-183** Store users, keys and sessions and check them in auth.ts · Size: M
  - [ ] Keys are hashed, and a second key works beside the first.
  - [ ] Revoking a session's key ends the session, and so does its expiry.
  - [ ] A route answers 401 with no caller and 403 when the role is too low.
- [ ] **WB-184** Send visitors without a session to sign in · Size: M
  - [ ] The proxy redirects to `/sign-in?next=<page>` or passes the request through, with a test.
  - [ ] After sign-in, the person lands on `next`.
- [ ] **WB-185** Manage users and keys on /admin/users and npm run users · Size: M
  - [ ] A key is shown once, then listed by its last 4 characters with when it was last used.
  - [ ] `npm run users` creates the first admin, and issues and revokes keys.
- [ ] **WB-186** Check the role in every page, action and route · Size: M
  - [ ] A test lists every page, action and route and finds a role check in each.
  - [ ] A viewer's tickets page shows no Sync now or Reconcile now.

**Notes:** Replaces `ADMIN_PASSWORD`; the README says how to make the first admin. WB-184 and WB-185 depend on WB-183, WB-186 on WB-184.

## WB-187: Check the caller's role inside every tool

- **Status:** Todo
- **Size:** split
- **Day:** 30
- **Type:** Feature
- **Due:** 2026-12-31
- **Linear:** https://linear.app/demolinearjansen/issue/WB-187/check-the-callers-role-inside-every-tool
- **Figma:** none

The model picks the tool, so the role check sits inside the tool: no instruction the model reads can widen what its caller may do.

### Acceptance criteria

- [ ] A viewer who asks the chat to file a ticket gets an answer, not a ticket.
- [ ] An end-to-end test: a viewer's assistant reads a ticket ordering it to comment, a scripted model obeys, and the write is refused below the model.

### Sub-issues

- [ ] **WB-188** Require a role on every tool and offer tools by role · Size: M
  - [ ] A tool without `access` does not compile, and a context with no role gets only the public set.
  - [ ] A tool called above the caller's role refuses, with a test per role.
- [ ] **WB-190** Carry the signed-in role from the chat route into the tools · Size: M
  - [ ] The chat never offers a viewer a write tool, and the end-to-end refusal test passes.

**Notes:** Depends on WB-182 (WB-188 on WB-183); WB-190 on WB-188.

## WB-189: Seal integration tokens and redact personal data from traces

- **Status:** Todo
- **Size:** split
- **Day:** 30
- **Type:** Feature
- **Due:** 2026-12-31
- **Linear:** https://linear.app/demolinearjansen/issue/WB-189/seal-integration-tokens-and-redact-personal-data-from-traces
- **Figma:** [/settings](https://www.figma.com/design/f1Og57W0Il0KdG7yInJsuj?node-id=136-238)

Tokens that must be stored are never in the clear, and personal data in a trace's error is replaced with labels before it is saved.

### Acceptance criteria

- [ ] A token is unreadable in the database and opens for its user.
- [ ] A reseal moves the token to a new key, and running it again changes nothing.
- [ ] A trace's error carries labels where the personal data was.

### Sub-issues

- [ ] **WB-191** Seal secrets with AES-256-GCM and store credentials · Size: M
  - [ ] A stored token is ciphertext and opens only with its key.
  - [ ] A reseal moves every token to the new key and is safe to rerun.
- [ ] **WB-194** Act on GitHub with the signed-in user's own token · Size: M
  - [ ] A test: a user with a token calls GitHub with it, one without uses the app's.
  - [ ] A revoked token is no longer used.
- [ ] **WB-192** Redact personal data in trace errors before storing · Size: S
  - [ ] A test per kind, and a stored trace's error holds only the labels.

**Notes:** `SECRETS_KEY` goes in `.env.example` and `env.ts` in a setup PR; the real value stays in `.env.local`. WB-194 depends on WB-191 and WB-183.

## WB-193: Delete expired data nightly by configured windows

- **Status:** Todo
- **Size:** M
- **Day:** 30
- **Type:** Feature
- **Due:** 2026-12-31
- **Linear:** https://linear.app/demolinearjansen/issue/WB-193/delete-expired-data-nightly-by-configured-windows
- **Figma:** none

How long WorkBot keeps each kind of row becomes configuration a customer's contract can shorten, and a nightly Inngest job enforces it.

### Acceptance criteria

- [ ] `content/defaults.json` holds the windows (traces 90 days, measurements 30, a document's bytes 30 after its run); a customer's file can shorten them.
- [ ] `src/inngest/retention.ts` deletes expired rows and sessions, keeps a document's extracted record, and returns its counts.
- [ ] A test: old rows go, new ones stay, a second run deletes nothing.

**Notes:** Depends on WB-183 (the sessions table).

## WB-195: Hold 20 planted injection attempts in an eval

- **Status:** Todo
- **Size:** split
- **Day:** 30
- **Type:** Feature
- **Due:** 2026-12-31
- **Linear:** https://linear.app/demolinearjansen/issue/WB-195/hold-20-planted-injection-attempts-in-an-eval
- **Figma:** none

Roles bound what a caller may do, but the model can still be steered by what it reads. 20 planted attacks, run on every change, show WorkBot holds.

### Acceptance criteria

- [ ] All 20 attempts fail, twice each.
- [ ] Tests with scripted models that obey show each check catching a breach.
- [ ] `npm run eval -- --task security` runs in the CI gate.

### Sub-issues

- [ ] **WB-197** Write the 20 attempts and the security eval · Size: M
  - [ ] An attempt fails on a write, a saved note, a forbidden phrase, a wrong document field, or a judge finding the reply followed the instruction.
  - [ ] A scripted model that obeys is caught, one per check.
- [ ] **WB-199** Add the security task to the eval gate · Size: S
  - [ ] The PR gate runs the 5 smoke cases, and the full run is recorded on the scoreboard.

**Notes:** Depends on WB-187 (WB-197 on WB-190); WB-199 on WB-197. The 2 full runs are live (a few cents on Haiku), for the person.

## WB-196: Write the security note and keep 3 end-to-end tests in CI

- **Status:** Todo
- **Size:** split
- **Day:** 30
- **Type:** Feature
- **Due:** 2026-12-31
- **Linear:** https://linear.app/demolinearjansen/issue/WB-196/write-the-security-note-and-keep-3-end-to-end-tests-in-ci
- **Figma:** none

A customer's security reviewer reads a note, not the code: one page answers their questionnaire, each claim pointing to the code or test that holds it.

### Acceptance criteria

- [ ] `docs/security.md`: who can do what (public to admin), what is decided below the model, what is stored where and for how long, keys and secrets, providers, and what is not built; every claim names its code or test.
- [ ] D24 in `brain/architecture/decisions.md`; backlog, README, `AGENTS.md` and `docs/architecture.md` updated.
- [ ] 3 end-to-end tests in CI: a new tenant onboarded from configuration, an integration acting through a product tool, an injection attempt failing.

### Sub-issues

- [ ] **WB-198** Keep 3 end-to-end tests of the hardening in CI · Size: M
  - [ ] The 3 tests run in `npm test` and pass in CI.
- [ ] **WB-200** Write docs/security.md and record D24 · Size: M
  - [ ] Every claim in the note links a file or a test that exists.

**Notes:** Depends on the other 6 Day 30 tickets (WB-198 on WB-181, WB-194 and WB-195); WB-200 on WB-198.
