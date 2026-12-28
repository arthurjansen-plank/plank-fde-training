# Fleet tasks

The open batch: small tasks for the agent fleet, written with `/brief` or `/linear-fleet` (one Linear ticket split into
tasks). `node scripts/fleet.mjs file docs/fleet-tasks.md` files each one as a GitHub issue labeled `fleet`. Numbers go
on from the batches in `docs/fleet/`, so a new task never shares a title with a filed one; a finished batch moves there.

## F70: Add an MCP client and the GitHub connection

### Goal

WorkBot can connect to a remote MCP server, list its tools and call them, with GitHub's server as the first one: one
small client that later tickets (the ticket sync and the ticket tools) build on. Part of WB-147: Connect WorkBot to
GitHub's MCP server.

### Acceptance criteria

- [ ] `src/lib/mcp.ts` exports `connectMcp(transport)`, which connects an SDK `Client` and returns `tools` (the server's
      tool list), `call(name, args)` and `close()`. `call` returns the result's text parts joined with a newline, and
      throws an `Error` with the server's text when the result has `isError`.
- [ ] `src/lib/mcp.ts` exports `remote(url, token, headers)`, a `StreamableHTTPClientTransport` that sends
      `Authorization: Bearer <token>` plus the given headers on every request, and `withMcp(connect, fn)`, which opens a
      connection, runs `fn(mcp)`, returns its value, and closes the connection even when `fn` throws.
- [ ] `src/lib/github.ts` exports `GITHUB_MCP_URL` (`https://api.githubcopilot.com/mcp/`), `githubEnabled()` (true only
      when `env.githubToken` is set and `env.githubRepo` is `owner/name`), `githubRepo()` (`{ owner, repo }`, throwing
      when not configured) and `githubConnect()`, which connects to that URL with the token and the header
      `X-MCP-Toolsets: issues`.
- [ ] The tests below pass, and `npm run check` passes.

### Constraints

Change only the files below. Read the settings through `env` from `@/lib/env` (they exist already: `githubToken`,
`githubRepo`); no `process.env`. No network in the tests: use the SDK's `InMemoryTransport` and an `McpServer`. No new
package (`@modelcontextprotocol/sdk` is installed). Nothing calls these functions yet; don't add tools or routes.

### Related code and docs

- changes: `src/lib/mcp.ts`
- changes: `src/lib/github.ts`
- changes: `src/lib/__tests__/mcp.test.ts`
- reads: `src/mcp/__tests__/database.test.ts`
- reads: `cli/github-probe.ts`
- reads: `docs/integrations.md`
- reads: `src/AGENTS.md`

### Test

Write first, in `src/lib/__tests__/mcp.test.ts`, with an `McpServer` of 2 tools linked by
`InMemoryTransport.createLinkedPair()`: `echo` (returns its `text` input as 2 text parts) and `fail` (returns
`isError: true` with the text "boom"). "lists the tools" expects `tools` to name both; "joins the text parts" expects
`call("echo", …)` to return both parts joined; "throws the server's message" expects `call("fail")` to reject with
"boom"; "closes after a throw" expects `withMcp` to close the connection when `fn` throws and rethrow; "the GitHub
connection" expects `githubEnabled()` false without a token and with a repo not in `owner/name` form (mock `@/lib/env`).
They fail today because `src/lib/mcp.ts` and `src/lib/github.ts` don't exist.

## F71: Sync a repository's issues into a tickets table

### Goal

WorkBot keeps a copy of the ticketing system's issues in Postgres, so the assistant searches a table instead of waiting
on GitHub, and keeps answering when the token or GitHub fails. Each pull asks only for what changed since the last one.
Part of WB-148: Sync GitHub issues into Postgres.

### Acceptance criteria

- [ ] `src/lib/schema.ts` adds 3 tables. `tickets`: `id` (primary key, `owner/repo#number`), `source`, `number`,
      `title`, `body`, `state`, `assignee` (nullable), `labels` (jsonb array of names), `link`, `updated_at`. `syncs`:
      `source` (primary key), `pulled_at`, `count`. `filings`: `kind`, `key`, `number` and `link` (both nullable),
      `claimed_at`, primary key `(kind, key)`; nothing writes it yet.
- [ ] `src/lib/tickets.ts` exports `issuePages(mcp, { owner, repo, since })`, an async generator that calls the
      `list_issues` tool a page at a time (`perPage` 100, `orderBy` `UPDATED_AT`, `direction` `ASC`, `after` the last
      page's `endCursor`, `since` only when given) until `hasNextPage` is false. Each page's text is parsed with a Zod
      schema, and a page that doesn't parse throws with the reason.
- [ ] `pullTickets(mcp, { owner, repo })` sends `since` = the latest `updated_at` stored for that source (nothing on
      the first pull), upserts each issue (`ON CONFLICT (id) DO UPDATE` from `excluded`), records the pull in `syncs`
      even when nothing changed, and returns the number of issues it got.
- [ ] `listTickets(source)` (newest `updated_at` first), `findTickets(words)` (every word matched with `ilike` on title
      or body, at most 10) and `lastSync(source)` (`{ pulledAt, count }` or `undefined`), each row parsed with Zod.
- [ ] The tests below pass, and `npm run check` passes.

### Constraints

Change only the files below. Take the connection as an `Mcp` from `@/lib/mcp` (`call(name, args)` returns the text);
never connect to GitHub here. Treat `list_issues`' text as JSON in the shape GitHub's MCP server returns:
`{ issues: [...], pageInfo: { hasNextPage, endCursor } }`, each issue with `number`, `title`, `body` (may be null),
`state`, `labels` (objects with `name`), `assignees` or `assignee` (objects with `login`), `updated_at` and
`html_url`. Accept both an absent field and null where GitHub may leave one out; when `html_url` is missing, build
`https://github.com/<owner>/<repo>/issues/<number>`. Store the state in lowercase. SQL values as `$1` params only. No
network in the tests.

### Related code and docs

- changes: `src/lib/schema.ts`
- changes: `src/lib/tickets.ts`
- changes: `src/lib/__tests__/tickets.test.ts`
- reads: `src/lib/mcp.ts`
- reads: `src/lib/__tests__/mcp.test.ts`
- reads: `src/lib/__tests__/prompts.test.ts`
- reads: `docs/integrations.md`
- reads: `src/AGENTS.md`

### Test

Write first, in `src/lib/__tests__/tickets.test.ts`, with a fake GitHub: an `McpServer` linked by
`InMemoryTransport.createLinkedPair()` whose `list_issues` tool serves 3 issues from an array, 2 a page, filtered by
`since` and recording the arguments of each call. "the first pull gets every issue over 2 pages" expects 3 rows, 2
calls, and no `since` in either. "the next pull sends the latest updated_at and updates a closed issue" closes one
issue (new `updated_at`), pulls again, and expects that `since` and the row's state `closed`. "a pull with nothing new
records its time" expects `lastSync` to move and its count to be 0. "findTickets matches every word" expects one
issue for 2 words from its title. They fail today because `src/lib/tickets.ts` doesn't exist.

## F72: Pull the tickets every 15 minutes with Inngest

### Goal

The copy of the tickets stays fresh without anyone pressing a button: an Inngest function pulls what changed every 15
minutes, and on demand. A failed pull (an expired token, GitHub down) is retried by Inngest while searches keep reading
the last copy. Part of WB-148: Sync GitHub issues into Postgres.

### Acceptance criteria

- [ ] `src/inngest/events.ts` adds `ticketsSyncRequested` (`tickets/sync-requested`, no data), in the style of
      `watchRequested`.
- [ ] `src/inngest/sync-tickets.ts` exports `syncTickets`, created with `retries: 3` and 2 triggers:
      a cron every 15 minutes and `ticketsSyncRequested`. When `githubEnabled()` is false it returns `{ skipped: true }` and runs no step;
      otherwise one step, `pull`, runs `withMcp(githubConnect, (mcp) => pullTickets(mcp, githubRepo()))` and the
      function returns `{ pulled }`.
- [ ] `src/app/api/inngest/route.ts` serves it beside the other functions.
- [ ] The tests below pass, and `npm run check` passes.

### Constraints

Change only the files below. Read the settings only through `githubEnabled()` and `githubRepo()` in `@/lib/github`. No
network in the tests: mock `@/lib/github` and `@/lib/tickets`. Keep the route's comment and `enableUnauthedSync: false`.

### Related code and docs

- changes: `src/inngest/events.ts`
- changes: `src/inngest/sync-tickets.ts`
- changes: `src/inngest/__tests__/sync-tickets.test.ts`
- changes: `src/app/api/inngest/route.ts`
- reads: `src/inngest/watch.ts`
- reads: `src/inngest/__tests__/watch.test.ts`
- reads: `src/lib/tickets.ts`
- reads: `src/lib/github.ts`
- reads: `src/AGENTS.md`

### Test

Write first, in `src/inngest/__tests__/sync-tickets.test.ts`, with `InngestTestEngine` (a new engine per test).
"skips without a repository" mocks `githubEnabled` to false and expects `{ skipped: true }` and `pullTickets` never
called. "pulls with one" mocks it to true, `githubConnect` to a fake `Mcp` and `pullTickets` to 3, and expects
`{ pulled: 3 }`, `pullTickets` called with the fake and `githubRepo()`'s value, and the fake closed. They fail today
because `src/inngest/sync-tickets.ts` doesn't exist.

## F73: Show the synced tickets at /admin/tickets

### Goal

An admin sees the copy of the ticketing system, when it was last pulled, and can pull now, so they can tell whether
what the assistant searches is fresh. The screen follows the Figma frame linked on WB-148
(`docs/design/sync-github-issues-into-postgres.html`). Part of WB-148: Sync GitHub issues into Postgres.

### Acceptance criteria

- [ ] `/admin/tickets` (a Server Component, `await connection()` first) shows, when `githubEnabled()`: the repository
      (`owner/name`), the number of tickets and the time of the last pull with its count (`lastSync`), and a table of
      `listTickets(source)`: number, title, state (a badge), assignee or "—", labels and updated time, each row linking
      to the issue in a new tab. Without a repository it says how to set one (`GITHUB_TOKEN` and `GITHUB_REPO`) and
      shows no table; with one and no pull yet it says "Not pulled yet".
- [ ] A "Sync now" button runs `syncNow` in `src/app/admin/tickets/actions.ts` (a Server Action through
      `useActionState` and `PendingButton`): it pulls as the Inngest function does
      (`withMcp`, `githubConnect`, `pullTickets`), calls `refresh()`, and returns a message instead of throwing ("Pulled 2 changes.", or "The pull
      failed: <reason>"). It allows 12 pulls an hour (`rateLimiter`), because the page has no sign-in.
- [ ] `ADMIN_LINKS` in `src/app/admin/admin-nav.tsx` gets `{ href: "/admin/tickets", label: "Tickets" }` after
      Prompts, and its test checks the link.
- [ ] `README.md`'s admin pages and its Integrations section say what `/admin/tickets` shows.
- [ ] The tests below pass, and `npm run check` passes.

### Constraints

Change only the files below. Style with Tailwind and the shadcn components already in `src/components/ui/` (`Table`,
`Badge`, `Card`), like `/admin/evals`. Never show a token. No network in the tests: mock `@/lib/github` and
`@/lib/tickets`. Read `node_modules/next/dist/docs/` for Server Actions and `connection` first.

### Related code and docs

- changes: `src/app/admin/tickets/page.tsx`
- changes: `src/app/admin/tickets/actions.ts`
- changes: `src/app/admin/tickets/sync-form.tsx`
- changes: `src/app/admin/tickets/__tests__/actions.test.ts`
- changes: `src/app/admin/admin-nav.tsx`
- changes: `src/app/admin/__tests__/admin-nav.test.tsx`
- changes: `README.md`
- reads: `src/app/admin/evals/page.tsx`
- reads: `src/app/admin/inbox/actions.ts`
- reads: `src/app/admin/prompts/actions.ts`
- reads: `src/components/pending-button.tsx`
- reads: `src/lib/tickets.ts`
- reads: `src/lib/github.ts`
- reads: `docs/design/sync-github-issues-into-postgres.html`

### Test

Write first, in `src/app/admin/tickets/__tests__/actions.test.ts`. "says how to set a repository" mocks
`githubEnabled` to false and expects `syncNow` to return a message naming `GITHUB_REPO` without pulling. "pulls and
refreshes" expects `pullTickets` called once, `refresh` called, and "Pulled 2 changes." for 2. "reports a failed pull"
makes `githubConnect` reject with "unauthorized" and expects a message with that reason, not a throw. "allows 12 an
hour" expects the 13th call to be refused. They fail today because `src/app/admin/tickets/actions.ts` doesn't exist.

## F74: Make every ticket write happen once per key

### Goal

A write to the ticketing system (a new issue, a comment) happens once per idempotency key, however often the model or
the workflow engine repeats the call: the same key returns the first result, and a crash or a lost response never
makes a second issue. Part of WB-151: Make every ticket write happen once per key.

### Acceptance criteria

- [ ] `src/lib/filings.ts` exports `once(kind, key, write, find)`. `kind` is `"issue"` or `"comment"`, `write()` makes
      the write and returns `{ number, link }`, and `find()` looks in the ticketing system for a write already made
      under the key and returns `{ number, link }` or `undefined`. It returns a discriminated union on `status`: `made`
      or `repeat` with `number` and `link`, or `in_flight`.
- [ ] Before writing it claims `(kind, key)` in `filings` with one `INSERT … ON CONFLICT DO NOTHING`, and after the
      write it records `number` and `link`. A key with a recorded result returns `repeat` with it, and writes nothing.
      A key claimed less than 5 minutes ago with no result returns `in_flight`.
- [ ] A claim older than 5 minutes with no result (a crashed write) is taken over (one `UPDATE` that matches the old
      `claimed_at`, so 2 callers can't both take it), then `find()` runs first, and `write()` only when it finds
      nothing.
- [ ] When `write()` throws, `find()` runs: a write that reached the ticketing system is recorded and returned as
      `made`; otherwise the claim is deleted (the key is free again) and the error is thrown.
- [ ] The tests below pass, and `npm run check` passes.

### Constraints

Change only the files below. `once` knows nothing about GitHub: the caller passes `write` and `find`. SQL values as
`$1` params only; parse each `filings` row with Zod. `filings` is its own module so the ticket sync stays apart from the writes. No network in the tests.

### Related code and docs

- changes: `src/lib/filings.ts`
- changes: `src/lib/__tests__/filings.test.ts`
- reads: `src/lib/tickets.ts`
- reads: `src/lib/schema.ts`
- reads: `src/inngest/document-approval.ts`
- reads: `docs/integrations.md`
- reads: `src/AGENTS.md`

### Test

Write first, in `src/lib/__tests__/filings.test.ts`, with `write` and `find` as `vi.fn()`.
"the same key returns the first result" expects `made`, then `repeat` with the same number and one `write` call. "2
calls at once make one write" runs 2 `once` with one key through `Promise.all` and expects one `write` call. "a
failed write frees its key" makes `write` throw and `find` return `undefined`, expects the error, then a second call
to write. "a write in flight" expects `in_flight` for a fresh claim with no result. "a stale claim is found, not made
again" ages a claim past 5 minutes with SQL, makes `find` return an issue, and expects `made` with it and no `write`.
"a lost response is found" makes `write` throw after `find` would see the issue, and expects `made` with no second
write. "a comment under a key the filing used" expects both kinds to write once each. They fail today because `once`
doesn't exist.
