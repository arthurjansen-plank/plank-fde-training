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

## Probe

`npm run github:probe` (`cli/github-probe.ts`) connects to `https://api.githubcopilot.com/mcp/` with `GITHUB_TOKEN`
and the issues toolset, lists the tools, reads one page of `GITHUB_REPO`'s issues, and tries a bad token. It prints
each step's time.
