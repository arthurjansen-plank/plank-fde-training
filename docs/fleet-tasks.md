# Fleet tasks

The open batch: small tasks for the agent fleet, written with `/brief` or `/linear-fleet` (one Linear ticket split into
tasks). `node scripts/fleet.mjs file docs/fleet-tasks.md` files each one as a GitHub issue labeled `fleet`. Numbers go
on from the batches in `docs/fleet/`, so a new task never shares a title with a filed one; a finished batch moves there.

## F75: Give the chat find, file and comment tools for tickets

### Goal

The employee chat gets 3 tools that say what WorkBot means, instead of GitHub's issue tools: `find_ticket` reads the
synced copy, and `file_ticket` and `comment_on_ticket` write through GitHub's MCP server once per idempotency key, with
a dry run that describes the write and makes none. Part of WB-152: Add find, file and comment tools to the chat.

### Acceptance criteria

- [ ] `src/lib/github.ts` exports `githubTools(connect)`, 3 tools made with `tool()` from `@/lib/tool`. `find_ticket` (`words`)
      returns up to 10 tickets from `findTickets` (number, title, state, link), or a sentence saying none matched and to
      file one only if the person asks. `file_ticket` (`title`, `body`, `key`, `dry_run` default false) and
      `comment_on_ticket` (`number`, `text`, `key`, `dry_run` default false) go through `once` from `@/lib/filings`.
- [ ] Every write ends its body with the line `Filed by WorkBot (<key>).` (a comment: `Comment by WorkBot (<key>).`),
      so anyone can find it in GitHub by its key. `find` for `once` searches GitHub for that line with the
      `search_issues` tool (an issue) or reads the issue's comments with `issue_read` (a comment), and matches the line
      exactly. A dry run returns what would be written and calls neither `once` nor the server.
- [ ] Each tool's result names the number and link, says when the key was already used (`repeat`) or is still being
      written (`in_flight`). Each description says what it does, what it changes (an issue everyone with access to the
      repository sees), and what not to do: call `find_ticket` first, never file for a question, put nothing personal
      in a comment, and that nothing closes, reassigns or deletes a ticket.
- [ ] `employeeTools` in `src/lib/tools.ts` adds the 3 tools when `githubEnabled()` (an option `tickets`, its default
      from `githubEnabled()`), and `PRIVATE_TOOLS` in `src/lib/web-chat.ts` gets `file_ticket` and `comment_on_ticket`.
- [ ] `src/lib/__tests__/github.live.test.ts` (skipped by `npm test`) files an issue under a fresh key, files again under
      the same key and gets the same number, comments once, then closes the issue through the server's own
      `issue_write` (`method: "update"`, `state: "closed"`), which no product tool exposes.
- [ ] The tests below pass, and `npm run check` passes.

### Constraints

Change only the files below. Writes go through `connect()` and `withMcp`; GitHub's issue writes are `issue_write`
(`method: "create"`, `owner`, `repo`, `title`, `body`) and `add_issue_comment` (`owner`, `repo`, `issue_number`,
`body`), and each returns JSON with the new item's `url` (an issue's number is the url's last segment) rather than the
record. Parse what the server returns with Zod and fail loudly with the reason. Keep the existing tools and their
order; the new ones go last. The live test reads `GITHUB_TOKEN` and `GITHUB_REPO` through `githubEnabled()` and skips
without them. No network in the other tests: a fake GitHub on `InMemoryTransport`, as in `tickets.test.ts`.

### Related code and docs

- changes: `src/lib/github.ts`
- changes: `src/lib/__tests__/github.test.ts`
- changes: `src/lib/__tests__/github.live.test.ts`
- changes: `src/lib/tools.ts`
- changes: `src/lib/__tests__/tools.test.ts`
- changes: `src/lib/web-chat.ts`
- reads: `src/lib/filings.ts`
- reads: `src/lib/tickets.ts`
- reads: `src/lib/mcp.ts`
- reads: `src/lib/tool.ts`
- reads: `src/lib/__tests__/tickets.test.ts`
- reads: `docs/integrations.md`
- reads: `src/AGENTS.md`

### Test

Write first, in `src/lib/__tests__/github.test.ts`, against a fake GitHub (`issue_write`, `add_issue_comment`,
`search_issues`, `issue_read`) that keeps its issues in memory. "find_ticket finds by words" and "says when nothing
matches". "a dry run files nothing" expects no `issue_write` call. "files once per key, with the key line last"
expects one issue, its body's last line `Filed by WorkBot (REQ-88).`, and the same number on a second call. "2 filings
with one key at once make one issue". "a comment is made once per key, even under a key the filing used". In
`tools.test.ts`, "adds the ticket tools only with a repository" expects them last with `tickets: true`, absent
without. They fail today because `githubTools` doesn't exist.
