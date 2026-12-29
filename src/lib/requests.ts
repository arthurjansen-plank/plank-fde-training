import { io } from "next/cache";
import { z } from "zod";

import { TEAMS } from "@/lib/customer";
import { query, type Row } from "@/lib/db";
import {
  PRIORITIES,
  type Priority,
  type RequestChanges as Changes,
  type RequestFilters as Filters,
  requestModel,
  STATUSES,
  type Status,
  type Team,
  type WorkRequest,
} from "@/lib/request-model";

// The request schemas for this customer's teams: what the server checks.
export const {
  NewRequest,
  StoredRequest,
  RequestFilters,
  RequestChanges,
  parseRequestFilters,
} = requestModel(TEAMS);

// The queries for work requests, stored in the `requests` table
// (src/lib/schema.ts). Every row is parsed through the WorkRequest schema, so
// a bad row fails loudly here instead of reaching a page. Schemas, constants
// and labels live in src/lib/request-model.ts.

// Rows arrive in the shape WorkRequest expects: created_at is renamed to
// createdAt and written as an ISO string in UTC (2026-12-08T14:32:20.000Z),
// so a row is parsed as it is, with no mapping code.
const COLUMNS = `id, title, details, team, priority, status,
  to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "createdAt"`;

// A row whose team the customer no longer has fails loudly, as any bad row does.
const toRequest = (row: Row): WorkRequest => StoredRequest.parse(row);

// An id Postgres can compare with a uuid column. Any other string would make
// the query fail, so it simply matches no request.
const isId = (id: string) => z.uuid().safeParse(id).success;

// Validates the input, then stores and returns the new request.
// Throws a ZodError when the input is invalid: callers that show errors
// should safeParse with NewRequest first. Given an id it already has, it
// returns that request unchanged, so a workflow step that runs again files
// once (src/inngest/document-approval.ts).
export async function createRequest(
  input: unknown,
  id: string = crypto.randomUUID(),
): Promise<WorkRequest> {
  const data = NewRequest.parse(input);
  const rows = await query(
    `INSERT INTO requests (id, title, details, team, priority, status, created_at)
     VALUES ($1, $2, $3, $4, $5, 'open', $6)
     ON CONFLICT (id) DO UPDATE SET id = requests.id
     RETURNING ${COLUMNS}`,
    [
      z.uuid().parse(id),
      data.title,
      data.details,
      data.team,
      data.priority,
      new Date().toISOString(),
    ],
  );
  return toRequest(rows[0]);
}

// Requests that match the filters, newest first; no filters means every
// request. io() tells Next.js this read happens at request time, so pages
// that call it render on each request.
export async function listRequests(
  filters: Filters = {},
): Promise<WorkRequest[]> {
  await io();
  const rows = await query(
    `SELECT ${COLUMNS} FROM requests
     WHERE ($1::text IS NULL OR team = $1)
       AND ($2::text IS NULL OR status = $2)
     ORDER BY created_at DESC, seq DESC`,
    [filters.team ?? null, filters.status ?? null],
  );
  return rows.map(toRequest);
}

// The requests still open `days` after they were filed, the oldest first: the
// morning check-ins' list. 100 at most: each becomes a step of one run, and
// Inngest stops a run at 1,000.
export async function openSince(days: number): Promise<WorkRequest[]> {
  const before = new Date(Date.now() - days * 86_400_000).toISOString();
  const rows = await query(
    `SELECT ${COLUMNS} FROM requests
     WHERE status = 'open' AND created_at < $1
     ORDER BY created_at, seq LIMIT 100`,
    [before],
  );
  return rows.map(toRequest);
}

// One request by its id, or undefined when there is none. Reads at request
// time, like listRequests.
export async function getRequest(id: string): Promise<WorkRequest | undefined> {
  await io();
  if (!isId(id)) return undefined;
  const rows = await query(`SELECT ${COLUMNS} FROM requests WHERE id = $1`, [
    id,
  ]);
  return rows[0] && toRequest(rows[0]);
}

// Applies the changes (any of title, details, team, priority and status) and
// returns the updated request, or undefined when no request has that id.
// A field left out keeps its value. Throws a ZodError when a change is invalid.
export async function updateRequest(
  id: string,
  changes: Changes,
): Promise<WorkRequest | undefined> {
  const data = RequestChanges.parse(changes);
  if (!isId(id)) return undefined;
  const rows = await query(
    `UPDATE requests SET
       title    = COALESCE($2, title),
       details  = COALESCE($3, details),
       team     = COALESCE($4, team),
       priority = COALESCE($5, priority),
       status   = COALESCE($6, status)
     WHERE id = $1
     RETURNING ${COLUMNS}`,
    [
      id,
      data.title ?? null,
      data.details ?? null,
      data.team ?? null,
      data.priority ?? null,
      data.status ?? null,
    ],
  );
  return rows[0] && toRequest(rows[0]);
}

// The numbers a generated page shows: how many requests there are, split by
// status, team and priority (every value listed, 0 when it has none), and the
// latest ones. The counts come from one grouped query (GROUPING SETS), the
// latest from a second; both read at request time.
export type RequestSummary = {
  total: number;
  byStatus: Record<Status, number>;
  byTeam: Record<Team, number>;
  byPriority: Record<Priority, number>;
  latest: WorkRequest[];
};

export const SUMMARY_LATEST = 10;

const CountRow = z.object({
  status: z.enum(STATUSES).nullable(),
  team: z.enum(TEAMS).nullable(),
  priority: z.enum(PRIORITIES).nullable(),
  count: z.coerce.number().int(),
});

const zeros = <T extends string>(keys: readonly T[]) =>
  Object.fromEntries(keys.map((key) => [key, 0])) as Record<T, number>;

export async function requestSummary(): Promise<RequestSummary> {
  await io();
  const [counts, latest] = await Promise.all([
    query(
      `SELECT status, team, priority, count(*) AS count FROM requests
       GROUP BY GROUPING SETS ((status), (team), (priority))`,
    ),
    query(
      `SELECT ${COLUMNS} FROM requests
       ORDER BY created_at DESC, seq DESC LIMIT $1`,
      [SUMMARY_LATEST],
    ),
  ]);
  const summary: RequestSummary = {
    total: 0,
    byStatus: zeros(STATUSES),
    byTeam: zeros(TEAMS),
    byPriority: zeros(PRIORITIES),
    latest: latest.map(toRequest),
  };
  for (const row of counts.map((r) => CountRow.parse(r))) {
    if (row.status) {
      summary.byStatus[row.status] = row.count;
      summary.total += row.count;
    } else if (row.team) summary.byTeam[row.team] = row.count;
    else if (row.priority) summary.byPriority[row.priority] = row.count;
  }
  return summary;
}

// Deletes one request (and, by cascade, its reports, recordings and
// documents). Used to undo a request whose document couldn't be kept.
export async function deleteRequest(id: string): Promise<void> {
  if (!isId(id)) return;
  await query("DELETE FROM requests WHERE id = $1", [id]);
}

// Deletes every request. For tests only.
export async function clearRequests(): Promise<void> {
  await query("DELETE FROM requests");
}
