# Day 3: Linear, MCP servers and the request flow

Dec 7 · PRs #25–#37 · Linear WB-17 to WB-23

## What we built

- **Review fixes** (#25, #26): `/api/health` runs on each request; tooling
  moved to `devDependencies`; CI reads the repository only.
- **A backlog in Linear**: 24 tickets (team WB), each with 2 to 4 acceptance
  criteria and a size (S under an hour, M 2 to 4 hours), some with a Figma
  frame. `docs/backlog.md` copies them (#27, #37).
- **A commit pattern** (#28): `[TYPE] Short message (WB-<n>)`.
- **MCP servers** (#29): `.mcp.json` connects Linear, GitHub and Figma.
- **The request flow**, one ticket per PR, each read from Linear:

  | Ticket | What                                         | PR  |
  | ------ | -------------------------------------------- | --- |
  | WB-17  | Request data model (Zod) and in-memory store | #30 |
  | WB-18  | `GET` and `POST /api/requests`               | #31 |
  | WB-20  | `/requests` list with badges                 | #32 |
  | WB-19  | `/requests/new` form with a Server Action    | #33 |
  | WB-22  | Admin shell with side navigation             | #34 |
  | WB-23  | Settings moved to `/admin/settings`          | #35 |
  | WB-21  | Admin overview: a count per status           | #36 |

## Numbers

- 7 tickets shipped in about 50 minutes (#30 to #36).
- Pull request open to merge: 1 to 4 minutes each, including the wait for
  the owner's approval.
- Tests: from 20 to 43.

## What we learned

- **Don't reinstall under a running dev server.** `npm ci` deleted
  `node_modules` while `next dev` ran, and Turbopack lost a module. Restarting
  wasn't enough: its cache in `.next/` kept the error. The fix is stop,
  `rm -rf .next`, start. Tests, CI and Vercel all passed, because each starts
  a fresh process.
- **An in-memory store is one per server process.** Locally one process
  serves everything; on Vercel each route can run in its own, so a request
  filed on the form doesn't show on the list. Accepted until Day 5's
  Postgres (WB-12). The day's "done when" was checked on a local production
  server.
- **Cache Components needs request data inside `<Suspense>`.** Pages read the
  store through `io()` and render on each request behind a static shell.
- **Review the branch, not the working tree.** Codex flagged untracked files
  from the next ticket; setting them aside first fixed it.
- **Ticket numbers are permanent.** Ours differ from the course's reference
  run because the Day 3 tickets were created last; each ticket's notes name
  the course ticket it matches.
- **Free plans have limits.** Figma's Starter plan allows few MCP calls a
  month, so some frames are still to draw.

## Open

- On Vercel, the list, detail and admin pages see only their own process's
  requests until WB-12 (Postgres).
- Figma frames for some screens are outdated or missing (plan limit).
