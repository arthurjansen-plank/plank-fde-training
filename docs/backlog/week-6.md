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
