import { z } from "zod";

import { query } from "@/lib/db";
import type { Mcp } from "@/lib/mcp";
import { fromIssue, Ticket } from "@/lib/unified";

// A copy of a repository's issues in Postgres (`tickets` table), pulled
// through GitHub's MCP server a page at a time, asking only for what changed
// since the last pull. The assistant searches the copy, not GitHub.

const MAX_PAGES = 200;

const IssuePage = z.object({
  issues: z.array(z.unknown()),
  pageInfo: z
    .object({
      hasNextPage: z.boolean().nullish(),
      endCursor: z.string().nullish(),
    })
    .nullish(),
});

// pg and PGlite give a Date; String() on one would drop its milliseconds.
const toDate = (value: unknown) =>
  value instanceof Date ? value : new Date(String(value));

export type Repo = { owner: string; repo: string };

function parsePage(text: string, source: string) {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (error) {
    throw new Error(
      `list_issues returned text that is not JSON: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
  try {
    const { issues, pageInfo } = IssuePage.parse(json);
    return {
      tickets: issues.map((issue) => fromIssue(source, issue)),
      pageInfo,
    };
  } catch (error) {
    if (!(error instanceof z.ZodError)) throw error;
    throw new Error(
      `list_issues returned an unexpected page: ${z.prettifyError(error)}`,
    );
  }
}

// The issues of a repository, one page at a time, oldest update first.
export async function* issuePages(
  mcp: Mcp,
  { owner, repo, since }: Repo & { since?: string },
): AsyncGenerator<Ticket[]> {
  let after: string | undefined;
  for (let n = 0; n < MAX_PAGES; n += 1) {
    const text = await mcp.call("list_issues", {
      owner,
      repo,
      perPage: 100,
      orderBy: "UPDATED_AT",
      direction: "ASC",
      ...(after ? { after } : {}),
      ...(since ? { since } : {}),
    });
    const { tickets, pageInfo } = parsePage(text, `${owner}/${repo}`);
    yield tickets;
    if (!pageInfo?.hasNextPage || !pageInfo.endCursor) return;
    if (pageInfo.endCursor === after) {
      throw new Error("list_issues returned the same cursor twice");
    }
    after = pageInfo.endCursor;
  }
  throw new Error(`list_issues went past ${MAX_PAGES} pages`);
}

const COLUMNS =
  "id, source, number, title, body, state, assignee, labels, link, team, team_rule, raw, updated_at, received_at";

const fromJson = (value: unknown) =>
  typeof value === "string" ? JSON.parse(value) : value;

function toTicket(row: Record<string, unknown>): Ticket {
  return Ticket.parse({
    id: row.id,
    source: row.source,
    number: row.number === null ? null : Number(row.number),
    title: row.title,
    body: row.body,
    state: row.state,
    assignee: row.assignee ?? null,
    labels: fromJson(row.labels),
    link: row.link,
    team: row.team ?? null,
    teamRule: row.team_rule ?? null,
    raw: fromJson(row.raw),
    updatedAt: toDate(row.updated_at),
    receivedAt: toDate(row.received_at),
  });
}

// How far our clock may be ahead of GitHub's.
const CLOCK_SKEW_MS = 5 * 60_000;

// Where the next pull starts, as an ISO time; none for a full read. The webhook
// writes rows too, and one it wrote says nothing about what the pulls have read:
// so never later than the last finished pull started, and before one has, only
// the rows no delivery wrote count.
async function watermark(
  source: string,
  sync: { pulledAt: Date } | undefined,
): Promise<string | undefined> {
  const unread = `AND NOT EXISTS (SELECT 1 FROM ticket_events AS e
    WHERE e.ticket_id = tickets.id AND e.path = 'webhook')`;
  const rows = await query(
    `SELECT max(updated_at) AS latest FROM tickets
     WHERE source = $1 ${sync ? "" : unread}`,
    [source],
  );
  if (!rows[0]?.latest) return undefined;
  const latest = toDate(rows[0].latest).getTime();
  const limit = sync ? sync.pulledAt.getTime() - CLOCK_SKEW_MS : latest;
  return new Date(Math.min(latest, limit)).toISOString();
}

// Writes the tickets in one statement. A repeated id keeps its newest copy,
// and a copy older than the stored row changes nothing. A source that knows no
// team leaves the stored one, and received_at stays the first time.
export async function upsertTickets(tickets: Ticket[]): Promise<void> {
  await writeTickets(tickets, ">=");
}

// upsertTickets' statement, returning the ids it wrote. With ">" a stored row
// changes only for a newer copy, so of two writers only one gets its id.
async function writeTickets(
  tickets: Ticket[],
  newer: ">" | ">=",
): Promise<Set<string>> {
  const byId = new Map<string, Ticket>();
  for (const ticket of tickets) {
    const seen = byId.get(ticket.id);
    if (!seen || ticket.updatedAt >= seen.updatedAt) {
      byId.set(ticket.id, ticket);
    }
  }
  if (byId.size === 0) return new Set();
  const params: unknown[] = [];
  const rows = [...byId.values()].map((ticket) => {
    const values = [
      ticket.id,
      ticket.source,
      ticket.number,
      ticket.title,
      ticket.body,
      ticket.state,
      ticket.assignee,
      JSON.stringify(ticket.labels),
      ticket.link,
      ticket.team,
      ticket.teamRule,
      JSON.stringify(ticket.raw),
      ticket.updatedAt.toISOString(),
      ticket.receivedAt.toISOString(),
    ];
    const start = params.length;
    params.push(...values);
    return `(${values.map((_, i) => `$${start + i + 1}`).join(", ")})`;
  });
  const written = await query(
    `INSERT INTO tickets (${COLUMNS})
     VALUES ${rows.join(", ")}
     ON CONFLICT (id) DO UPDATE SET
       title = excluded.title,
       body = excluded.body,
       state = excluded.state,
       assignee = excluded.assignee,
       labels = excluded.labels,
       link = excluded.link,
       team = COALESCE(excluded.team, tickets.team),
       team_rule = COALESCE(excluded.team_rule, tickets.team_rule),
       raw = excluded.raw,
       updated_at = excluded.updated_at
     WHERE excluded.updated_at ${newer} tickets.updated_at
     RETURNING id`,
    params,
  );
  return new Set(written.map((row) => String(row.id)));
}

// Upserts, and returns the tickets that are new or newer than their row: they
// arrived now, so only they have a lag. Of two writers, one gets each.
export async function receiveTickets(tickets: Ticket[]): Promise<Ticket[]> {
  const arrived = await writeTickets(tickets, ">");
  // The rest: a copy as old as its row still refreshes it.
  await upsertTickets(tickets);
  return tickets.filter((ticket) => arrived.has(ticket.id));
}

// Removes tickets the source deleted. An id the copy doesn't hold is ignored.
export async function deleteTickets(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await query(
    `DELETE FROM tickets WHERE id IN (${ids.map((_, i) => `$${i + 1}`).join(", ")})`,
    ids,
  );
}

export type Path = "pull" | "webhook" | "reconcile";

// lag_ms is an integer column: about 24 days at most.
const MAX_LAG_MS = 2_147_483_647;

async function logEvents(
  path: Path,
  kind: "lag" | "missed",
  tickets: Ticket[],
  now: Date,
): Promise<void> {
  if (tickets.length === 0) return;
  const params: unknown[] = [path, kind, now.toISOString()];
  const rows = tickets.map((ticket) => {
    const lag = now.getTime() - ticket.updatedAt.getTime();
    params.push(
      ticket.source,
      ticket.id,
      Math.min(Math.max(lag, 0), MAX_LAG_MS),
    );
    const n = params.length;
    return `($${n - 2}, $${n - 1}, $1, $2, $${n}, $3)`;
  });
  await query(
    `INSERT INTO ticket_events (source, ticket_id, path, kind, lag_ms, at)
     VALUES ${rows.join(", ")}`,
    params,
  );
}

// Logs how long after its last change each ticket reached the copy.
export async function logLag(
  path: Path,
  tickets: Ticket[],
  now = new Date(),
): Promise<void> {
  await logEvents(path, "lag", tickets, now);
}

// Pulls what changed since the last pull, upserts it, records the pull (even
// when nothing changed) and returns how many issues it got.
export async function pullTickets(mcp: Mcp, repo: Repo): Promise<number> {
  const source = `${repo.owner}/${repo.repo}`;
  const startedAt = new Date();
  const sync = await lastSync(source);
  const since = await watermark(source, sync);
  // Until one pull has finished, this is still the backfill, not a lag: a first
  // pull that failed halfway leaves rows, and so a `since`.
  const backfill = !since || !sync;
  let count = 0;
  for await (const page of issuePages(mcp, { ...repo, since })) {
    count += page.length;
    // That leaves out the newest ticket, read again on every pull, and what a
    // delivery or another pull wrote first.
    const arrived = await receiveTickets(page);
    if (!backfill) await logLag("pull", arrived);
  }
  await query(
    `INSERT INTO syncs (source, pulled_at, count) VALUES ($1, $2, $3)
     ON CONFLICT (source) DO UPDATE SET
       pulled_at = excluded.pulled_at,
       count = excluded.count`,
    [source, startedAt.toISOString(), count],
  );
  return count;
}

// Reads every issue and makes the copy match: what the pulls missed is written
// and logged, what the source no longer holds is deleted and logged. A page
// that fails throws before anything changes.
export async function reconcileTickets(
  mcp: Mcp,
  repo: Repo,
  now?: Date,
): Promise<{ missed: number; gone: number }> {
  const source = `${repo.owner}/${repo.repo}`;
  const updatedById = async () => {
    const rows = await query(
      "SELECT id, updated_at FROM tickets WHERE source = $1",
      [source],
    );
    return new Map(rows.map((row) => [String(row.id), toDate(row.updated_at)]));
  };
  const newerThan = (rows: Map<string, Date>, ticket: Ticket) => {
    const updated = rows.get(ticket.id);
    return !updated || ticket.updatedAt > updated;
  };
  // Read before the pages: a row written while they load is never "gone".
  const before = await updatedById();
  // Ids of every issue, but whole tickets only where the copy was behind.
  const held = new Set<string>();
  const behind = new Map<string, Ticket>();
  for await (const page of issuePages(mcp, repo)) {
    for (const ticket of page) {
      held.add(ticket.id);
      if (newerThan(before, ticket)) behind.set(ticket.id, ticket);
    }
  }
  const at = now ?? new Date();

  // Read again: a pull may have written some while the pages loaded.
  const stored = await updatedById();
  const missed = [...behind.values()].filter((ticket) =>
    newerThan(stored, ticket),
  );
  // In batches: one statement takes only so many params.
  for (let i = 0; i < missed.length; i += 100) {
    const batch = missed.slice(i, i + 100);
    await upsertTickets(batch);
    await logEvents("reconcile", "missed", batch, at);
  }

  const vanished = [...before.keys()].filter((id) => !held.has(id));
  if (vanished.length === 0) return { missed: missed.length, gone: 0 };
  // One statement, so no row is deleted without its event.
  const gone = await query(
    `WITH deleted AS (
       DELETE FROM tickets
       WHERE source = $1
         AND id IN (${vanished.map((_, i) => `$${i + 3}`).join(", ")})
       RETURNING id
     )
     INSERT INTO ticket_events (source, ticket_id, path, kind, at)
     SELECT $1, id, 'reconcile', 'gone', $2::timestamptz FROM deleted
     RETURNING ticket_id`,
    [source, at.toISOString(), ...vanished],
  );
  return { missed: missed.length, gone: gone.length };
}

const LagSummary = z.object({
  size: z.number().int(),
  lag: z.object({
    webhook: z.number().nullable(),
    pull: z.number().nullable(),
  }),
  missed: z.number().int(),
  gone: z.number().int(),
});

// The copy's size, and over the last `hours` the median lag by path and how
// much reconciliation had to fix.
export async function lagSummary(
  hours: number,
  now = new Date(),
): Promise<z.infer<typeof LagSummary>> {
  const from = new Date(now.getTime() - hours * 3_600_000);
  const median = (path: Path) =>
    `percentile_cont(0.5) WITHIN GROUP (ORDER BY lag_ms)
       FILTER (WHERE kind = 'lag' AND path = '${path}')`;
  const [row] = await query(
    `SELECT (SELECT count(*) FROM tickets) AS size,
       ${median("webhook")} AS webhook,
       ${median("pull")} AS pull,
       count(*) FILTER (WHERE kind = 'missed') AS missed,
       count(*) FILTER (WHERE kind = 'gone') AS gone
     FROM ticket_events WHERE at >= $1 AND at <= $2`,
    [from.toISOString(), now.toISOString()],
  );
  const ms = (value: unknown) => (value === null ? null : Number(value));
  return LagSummary.parse({
    size: Number(row?.size),
    lag: { webhook: ms(row?.webhook), pull: ms(row?.pull) },
    missed: Number(row?.missed),
    gone: Number(row?.gone),
  });
}

export async function listTickets(source: string): Promise<Ticket[]> {
  const rows = await query(
    `SELECT ${COLUMNS} FROM tickets WHERE source = $1
     ORDER BY updated_at DESC, number DESC`,
    [source],
  );
  return rows.map(toTicket);
}

// The people tickets of a source are assigned to, each once.
export async function ticketAssignees(source: string): Promise<string[]> {
  const rows = await query(
    `SELECT DISTINCT assignee FROM tickets
     WHERE source = $1 AND assignee IS NOT NULL ORDER BY assignee`,
    [source],
  );
  return rows.map((row) => z.string().parse(row.assignee));
}

// Tickets whose title or body holds every word, 10 at most.
export async function findTickets(
  words: string[],
  source?: string,
): Promise<Ticket[]> {
  const terms = words.map((word) => word.trim()).filter(Boolean);
  if (terms.length === 0) return [];
  const escape = (word: string) => word.replace(/[\\%_]/g, "\\$&");
  const where = terms
    .map((_, i) => `(title ILIKE $${i + 1} OR body ILIKE $${i + 1})`)
    .join(" AND ");
  const rows = await query(
    `SELECT ${COLUMNS} FROM tickets
     WHERE ${where}${source ? ` AND source = $${terms.length + 1}` : ""}
     ORDER BY updated_at DESC, number DESC LIMIT 10`,
    [...terms.map((word) => `%${escape(word)}%`), ...(source ? [source] : [])],
  );
  return rows.map(toTicket);
}

const Sync = z.object({ pulledAt: z.date(), count: z.number().int() });

export async function lastSync(
  source: string,
): Promise<z.infer<typeof Sync> | undefined> {
  const rows = await query(
    "SELECT pulled_at, count FROM syncs WHERE source = $1",
    [source],
  );
  const row = rows[0];
  if (!row) return undefined;
  return Sync.parse({
    pulledAt: toDate(row.pulled_at),
    count: Number(row.count),
  });
}
