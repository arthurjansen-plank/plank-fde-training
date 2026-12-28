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
