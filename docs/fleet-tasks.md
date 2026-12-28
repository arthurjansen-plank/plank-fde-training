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

- [ ] `src/lib/mcp.ts` exports `connectMcp(transport)`, which connects an SDK `Client` and returns `{ tools, call,
    close }`: `tools` is the server's tool list, `call(name, args)` returns the result's text parts joined with a
      newline and throws an `Error` with the server's text when the result has `isError`, and `close()` closes the
      client.
- [ ] `src/lib/mcp.ts` exports `remote(url, token, headers)`, a `StreamableHTTPClientTransport` that sends
      `Authorization: Bearer <token>` plus the given headers on every request, and `withMcp(connect, fn)`, which opens a
      connection, runs `fn(mcp)`, returns its value, and closes the connection even when `fn` throws.
- [ ] `src/lib/github.ts` exports `GITHUB_MCP_URL` (`https://api.githubcopilot.com/mcp/`), `githubEnabled()` (true only
      when `env.githubToken` is set and `env.githubRepo` is `owner/name`), `githubRepo()` (`{ owner, repo }`, throwing
      when not configured) and `githubConnect()` (`connectMcp(remote(GITHUB_MCP_URL, token, { "X-MCP-Toolsets": "issues"
    }))`).
- [ ] The tests below pass, and `npm run check` passes.

### Constraints

Change only the files below. Read the settings through `env` from `@/lib/env` (they exist already: `githubToken`,
`githubRepo`); no `process.env`. No network in the tests: use the SDK's `InMemoryTransport` and an `McpServer`. No new
package (`@modelcontextprotocol/sdk` is installed). Nothing calls these functions yet; don't add tools or routes.

### Related code and docs

- changes: `src/lib/mcp.ts`
- changes: `src/lib/github.ts`
- changes: `src/lib/__tests__/mcp.test.ts`
- reads: `src/mcp/__tests__/database.test.ts` (how the repo links an in-memory client and server)
- reads: `cli/github-probe.ts` (the same connection, written with the SDK directly)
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
