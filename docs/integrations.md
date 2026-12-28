# Integrations

How WorkBot reaches the systems its customer already runs. Day 27 connects the first one, a ticketing system.

## Routes

The route decides what we own: the sign-in, the tool definitions, or a sync. Each customer system, the route it takes,
what that route needs, and whether its numbers here are measured or taken from the documentation (only a route we can
run today is measured).

| System                       | Route                        | What it needs                                            | Numbers                             |
| ---------------------------- | ---------------------------- | -------------------------------------------------------- | ----------------------------------- |
| Ticketing: GitHub issues     | GitHub's own MCP server      | A fine-grained token (Issues read and write on one repo) | Measured                            |
| Ticketing: the copy we query | Built in-house (a sync)      | The same token; a Postgres table and an Inngest function | Measured                            |
| CRM (contacts, deals)        | Composio                     | A Composio account and a CRM sandbox, connected per user | From the documentation (no account) |
| Ticketing, other vendors     | Nango (sync + unified model) | A Nango account, or its self-hosted server               | From the documentation (no account) |

Of what a platform adds beyond the sign-in, WorkBot needs one piece today: the sync. It is small enough to build here
(one table, one function), so no platform sits in the middle of every call.

## The flow

The sync copies the vendor's issues into a table the assistant searches. Only the 2 write tools go to the vendor, once
per idempotency key.

```mermaid
flowchart LR
  GH[(GitHub issues)]
  MCP[GitHub's MCP server]
  SYNC[sync-tickets<br/>Inngest, every 15 min]
  T[(tickets<br/>Postgres copy)]
  F[(filings<br/>one row per key)]
  FIND[find_ticket]
  FILE[file_ticket<br/>comment_on_ticket]
  CHAT[Employee chat]

  GH --- MCP
  MCP -->|list_issues, since the last pull| SYNC
  SYNC -->|upsert| T
  CHAT --> FIND -->|reads| T
  CHAT --> FILE -->|claim the key| F
  FILE ==>|write, once per key| MCP
```

The thick arrow is the only one that writes to the customer's system.

## What was built

| Piece             | Where                                              | What it does                                                                     |
| ----------------- | -------------------------------------------------- | -------------------------------------------------------------------------------- |
| MCP client        | `src/lib/mcp.ts`                                   | `connectMcp`, `remote` (https and a bearer token), `withMcp` (closes on a throw) |
| GitHub connection | `src/lib/github.ts`                                | `githubEnabled()` from `GITHUB_TOKEN` and `GITHUB_REPO`; the issues toolset only |
| The copy          | `src/lib/tickets.ts`, tables `tickets` and `syncs` | Pulls what changed since the last pull, a page of 100 at a time, and upserts it  |
| The schedule      | `src/inngest/sync-tickets.ts`                      | Every 15 minutes and on `tickets/sync-requested`; one run at a time, 3 retries   |
| The page          | `/admin/tickets`                                   | The copy, when it was last pulled, and Sync now (12 an hour)                     |
| Once per key      | `src/lib/filings.ts`, table `filings`              | Claims a key before a write; a crashed or lost write is looked up, not repeated  |
| The probe         | `npm run github:probe`                             | Connects, lists the tools, reads a page, tries a bad token, timing each step     |

## The tools the model sees

GitHub's issues toolset has 11 tools. The employee chat sees 3, named for what WorkBot means; the adapter supplies
GitHub's method and arguments. Each write ends with a line that names WorkBot and the key, so anyone finds it in
GitHub, and every write takes `dry_run`, which describes it and writes nothing. No tool closes, reassigns or deletes a
ticket; the public web chat gets none of them (`PRIVATE_TOOLS`).

| Tool                | Reads or writes                    | Input                              | GitHub tool behind it                                 |
| ------------------- | ---------------------------------- | ---------------------------------- | ----------------------------------------------------- |
| `find_ticket`       | Reads the copy (no call to GitHub) | `words`                            | None                                                  |
| `file_ticket`       | Writes an issue, once per key      | `title`, `body`, `key`, `dry_run`  | `issue_write` (create); lookup `list_issues`, newest  |
| `comment_on_ticket` | Writes a comment, once per key     | `number`, `text`, `key`, `dry_run` | `add_issue_comment`; lookup `issue_read` (every page) |

## The 3 routes compared

Each entry is **measured** (run here, on 2026-12-28), **docs** (the vendor's documentation, not run: each needs an
account we didn't open) or **unknown** (neither says).

| Question                     | GitHub's MCP server, with a token                                                                                                                                                               | Composio                                                                                                                                                                  | Nango                                                                                                                                                                 |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Time to a first working call | **Measured:** about 2 s from a token: connect 0.7–0.8 s, list the tools 0.4–0.5 s, a page of issues 0.5–0.8 s                                                                                   | **Unknown:** not run                                                                                                                                                      | **Unknown:** not run                                                                                                                                                  |
| Sign-in per user             | **Measured:** none; one fine-grained token for one repository, every write as its owner                                                                                                         | **Docs:** managed OAuth, a connected account per user (entity), refreshed by Composio                                                                                     | **Docs:** managed OAuth per connection, refreshed by Nango                                                                                                            |
| Control of the tool schemas  | **Measured:** the vendor's 11 tools, wrapped in our 3; we pick the names, inputs and descriptions                                                                                               | **Docs:** the catalog's tool definitions, used as they are                                                                                                                | **Docs:** actions and syncs are TypeScript functions we write, so the schema is ours                                                                                  |
| When the token expires       | **Measured:** the connection fails with "unauthorized: token authentication failed" before any tool runs; the sync fails and Inngest retries 3 times, `find_ticket` keeps reading the last copy | **Docs:** Composio refreshes OAuth tokens; a revoked account needs the user to connect again                                                                              | **Docs:** Nango refreshes OAuth tokens; a revoked connection fires a webhook                                                                                          |
| Coverage                     | **Measured:** issues only (`X-MCP-Toolsets: issues`); other toolsets exist, unused                                                                                                              | **Docs:** hundreds of apps, with triggers (webhooks into the agent)                                                                                                       | **Docs:** hundreds of APIs for auth; each sync or action is written per API                                                                                           |
| A synced copy                | **Measured:** ours, 287 lines (`tickets.ts`, `sync-tickets.ts`)                                                                                                                                 | **Docs:** none; calls go to the app each time                                                                                                                             | **Docs:** its core feature: records cached and kept fresh, changes streamed                                                                                           |
| Cost                         | **Measured:** no bill seen; **unknown:** GitHub's terms for the hosted server weren't checked                                                                                                   | **Docs:** free, no card: 10,000 tool calls a month, 10 linked accounts per app; then $18 a seat a month (coming soon), $0.001 a call over (pricing page, read 2026-12-28) | **Docs:** free, no card: 10 connections, 10,000 tool calls and 10 sync compute hours a month, so a synced copy fits; then $50 a month (pricing page, read 2026-12-28) |

To reproduce the measured column: put a fine-grained token (Issues read and write on one repository) and the repository
in `.env.local` as `GITHUB_TOKEN` and `GITHUB_REPO`, then run `npm run github:probe` (the times and the bad token),
`npm run test:live -- src/lib/__tests__/github.live.test.ts` (files, repeats, comments and closes an issue), and press
Sync now on `/admin/tickets`. The token's own facts (which repositories it reaches, when it expires) are on GitHub's
page on [managing your personal access tokens](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens).

## The choice (D21)

The vendor's own MCP server where one exists, with the sync built here; a platform for the long tail of systems no one
on the team wants to own. A platform comes back when the data must be synced from a system whose sync we'd rather not
write, or when each person must sign in with their own account: Nango for a sync, Composio for breadth.

## Out of scope, and why

- **A CRM through Composio:** it needs an account and a CRM sandbox, and no deliverable reads a contact yet.
- **Calendar reminders:** reminders already reach people through the outbox (Day 18); a calendar adds a second
  sign-in for no new outcome today.
- **Each person signing in with their own account:** one token files as its owner. Per-person sign-in (remote MCP
  with OAuth) waits for accounts in WorkBot itself (D4: an anonymous visitor, no accounts).

Sources for the docs column: [Composio connected accounts](https://docs.composio.dev/docs/auth-configuration/connected-accounts),
[Composio pricing](https://composio.dev/pricing), [Nango pricing](https://nango.dev/pricing),
[Nango GitHub](https://nango.dev/api-integrations/github).
