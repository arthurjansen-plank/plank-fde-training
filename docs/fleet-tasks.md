# Fleet tasks

The open batch: small tasks for the agent fleet, written with `/brief` or `/linear-fleet` (one Linear ticket split into
tasks). `node scripts/fleet.mjs file docs/fleet-tasks.md` files each one as a GitHub issue labeled `fleet`. Numbers go
on from the batches in `docs/fleet/`, so a new task never shares a title with a filed one; a finished batch moves there.

## F69: Show the eval scoreboard at /admin/evals

### Goal

A person sees how the evals move over time, on one admin page, without running anything. When done, `/admin/evals`
shows, from files and the traces table:

- a card per task (chat, triage, extract): the last full run's mean ± 95% margin, its commit, its case count, the
  baseline (the task's first full run) and a sparkline (an inline SVG polyline) of its last 10 runs;
- a table of every recorded run, newest first: when (UTC), task, commit, set (full or smoke), mean ± margin, and
  PASS or FAIL against the 0.70 floor (`FLOOR` in `src/lib/scoreboard.ts`);
- the day's failed model calls from `traces` (the last 24 hours, `ok = false`), grouped by name and model with a count:
  the calls a fallback had to cover;
- the frameworks comparison: the totals table of `docs/frameworks.md` (framework, runs, tokens in, dollars, findings);
- the fleet's numbers from `content/eval/fleet.json` (written by `node scripts/fleet.mjs report --json`): merged,
  reverts and their share, start-to-merge median and p90. A missing file shows "No fleet numbers yet".

The data lives in `src/lib/eval-board.ts`: `boardOf(entries)` (the cards: per task, the last full run, the baseline,
the last 10 means), `loadFleet(file?)` (Zod-parsed, `null` when the file is missing), `frameworkTotals(markdown)` (the
rows of the table whose header starts `| Framework | Runs |`) and `failedCalls(hours)` (one `query` with `$1` params,
rows parsed with Zod). The page follows `docs/design/show-the-scoreboard-at-admin-evals.html`, calls
`await connection()` first (it reads files on each request), and gets an "Evals" link in the admin nav, after Traces.

Part of WB-124: Show the scoreboard at /admin/evals.

### Acceptance criteria

- [ ] `src/lib/__tests__/eval-board.test.ts`: "builds a card per task" expects `boardOf` on 3 chat entries (full, smoke,
      full) to give the chat card the last full run, the first full run as baseline, and 3 sparkline means.
- [ ] "reads the frameworks totals" expects `frameworkTotals` on the real `docs/frameworks.md` to give 3 rows, LangGraph
      first with 5 runs and 15 findings.
- [ ] "has no fleet numbers without the file" expects `loadFleet` on a missing path to be `null`.
- [ ] `src/app/admin/evals/__tests__/page.test.tsx` renders the board with fixed data and finds each task's card, a FAIL
      row for a mean under 0.70, and "No fleet numbers yet".
- [ ] `ADMIN_LINKS` has `/admin/evals`, and the admin nav test expects it; `README.md` lists the route.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Don't change `src/lib/scoreboard.ts`, `src/lib/tracing.ts` or the eval files. The page
shows numbers only, never a trace's text, and no visitor id. No network or model call; tests use the in-memory database
or fixed data.

### Related code and docs

- changes: `src/lib/eval-board.ts`
- changes: `src/lib/__tests__/eval-board.test.ts`
- changes: `src/app/admin/evals/page.tsx`
- changes: `src/app/admin/evals/__tests__/page.test.tsx`
- changes: `src/app/admin/admin-nav.tsx`
- changes: `src/app/admin/__tests__/admin-nav.test.tsx`
- changes: `README.md`
- reads: `src/lib/scoreboard.ts`
- reads: `src/app/admin/traces/page.tsx`
- reads: `docs/design/show-the-scoreboard-at-admin-evals.html`
- reads: `docs/frameworks.md`
- reads: `content/eval/scoreboard.jsonl`

### Test

Write first, in `src/lib/__tests__/eval-board.test.ts`: "builds a card per task". It fails today because
`src/lib/eval-board.ts` doesn't exist.
