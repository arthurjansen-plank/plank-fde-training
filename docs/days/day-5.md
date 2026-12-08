# Day 5: Postgres, health checks, analytics and MCP servers

Dec 8 · PRs #49–#56 · Linear WB-12 to WB-16, WB-25, WB-26

## What we built

| Ticket | What                                                                | PR       |
| ------ | ------------------------------------------------------------------- | -------- |
| WB-12  | Requests stored in Postgres: `src/lib/db.ts`, `schema.ts`, local PG | #49      |
| WB-13  | `/api/health` checks the database (200 or 503); `error.tsx`         | #50      |
| WB-25  | A `/health` page and `npm run health` for the terminal              | #51      |
| WB-14  | A read-only database MCP server (built by a parallel session)       | #52      |
| WB-15  | The intake funnel in PostHog: a `visitor` cookie and `track()`      | #53      |
| WB-26  | Edit a request at `/requests/<id>/edit`                             | #54      |
| WB-16  | A PostHog MCP server; the funnel gaps it found, fixed               | #55, #56 |

- **Postgres** (#49): one file talks to the database, `query(text, params)`.
  It uses a Postgres server when `DATABASE_URL` is a `postgres://` URL, and
  an embedded one (PGlite, in `.data/pg`) otherwise. Tests use a fresh
  in-memory database each run. The table is created on connect, safe to run
  again.
- **Health** (#50, #51): `/api/health` makes one database call (`select 1`,
  5 s timeout). It answers 503 when the database is down; `error.tsx` shows
  an error id, never the message. `/health` shows the same check as a page,
  and `npm run health` prints it in one line, with exit code 1 when it fails.
- **Analytics** (#53): `src/proxy.ts` gives each visitor an anonymous id in
  a cookie. `track()` sends `request_form_viewed`, `request_submitted`,
  `request_viewed` and `request_status_changed` to PostHog after the page is
  sent, with ids and categories only, never typed text. A type lists every
  event, so a new event or property that isn't declared doesn't compile.
- **MCP servers** (#52, #55): `database` reads Postgres in a rolled-back
  `READ ONLY` transaction; `posthog` reads events through PostHog's API with
  3 tools (`get-events`, `get-event-definitions`, `check-event-fired`). Both
  are functions that take their dependencies, so tests talk to them in
  memory.
- **The MCP server found real gaps** (#56): on the real PostHog project it
  showed one extra `request_viewed` per status change: `refresh()`
  re-renders the page in the Server Action's response, and that render
  counted as a visit. Renders that answer an action (`Next-Action` header) no
  longer count. `request_status_changed` now carries `from`. A second run,
  read through the server, showed one view and both status changes.

## Numbers

| Loop (branch → merge)     | Coding | Total    |
| ------------------------- | ------ | -------- |
| WB-12 Postgres store      | 16:20  | 17:06    |
| WB-13 health and errors   | 4:47   | 6:43     |
| WB-25 health page and CLI | 3:06   | **4:33** |
| WB-15 PostHog funnel      | 8:39   | 9:59     |
| WB-26 edit a request      | 5:11   | **5:59** |
| WB-16 PostHog MCP server  | 3:46   | 6:06     |
| WB-16 funnel gaps         | 2:34   | **4:15** |
| **Average**               | 6:20   | **7:49** |

- 3 of 7 loops within the 6:00 target. Coding was the slowest step every
  time (it includes waiting for approvals and for API keys); the scripted
  steps took 1:29 on average, with CI the slowest of them (up to 1:35).
- Tests: from 142 to 230. New suites were checked by planting bugs on
  purpose; the only one missed removed a guard that a second layer also
  enforces.
- Codex review caught a database driver that answers `"1"` instead of `1`
  (#50) and a PostHog client that would send the personal key to any host
  (#55); both fixed. One finding (#54) was a false positive, proven on the
  built app before merging.

## What we learned

- **`.env.local` beats `.env`, even when empty.** An empty `POSTHOG_KEY=`
  in `.env.local` hid the real key in `.env`. One file now holds them all.
- **Detect Vercel with `VERCEL=1`.** `VERCEL_ENV` also appears in a local
  `.env` copied from Vercel, which made the local app use an in-memory
  database.
- **Never name a component `Error`.** It shadowed the global `Error` inside
  `error.tsx`, and the error id never showed.
- **PostHog has three key types.** `phc_` is the project key (sends events,
  public); `phx_` is a personal key (reads data, secret, needs read scopes);
  `phs_` is a project secret (not used here). The wrong type failed twice
  before the right one.
- **Secrets drift into the wrong file.** The personal keys were pasted into
  `.env.example`, which is committed. A check by prefix and length, never
  printing values, found them before any commit.
- **Analytics needs its own tests against real data.** Unit tests passed
  while every status change counted an extra view; only reading the real
  events, through the MCP server, showed it.
- **Local test runs send real events.** A built app started for a test reads
  `.env.local`, so it posts to the real PostHog project. Leave `POSTHOG_KEY`
  empty when testing.
- **A parallel session can take a ticket.** WB-14 was built and merged by
  another session while this one worked on the funnel; the loop only noticed
  it at the next pull.

## Open

- **Production still has no Postgres.** Vercel has no `DATABASE_URL`, so
  each function uses its own in-memory database and pages can disagree, as
  on Day 3. It needs a hosted Postgres, which is the owner's decision.
- `POSTHOG_KEY` is not set on Vercel yet, so production sends no events.
- `docs/backlog.md` still shows WB-12, 13, 15 and 16 as Todo; Linear has
  them Done.
