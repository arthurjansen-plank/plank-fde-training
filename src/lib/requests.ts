import { io } from "next/cache";
import { z } from "zod";

import { query, type Row } from "@/lib/db";
import {
  NewRequest,
  RequestChanges,
  type RequestFilters,
  WorkRequest,
} from "@/lib/request-model";

// The queries for work requests, stored in the `requests` table
// (src/lib/schema.ts). Every row is parsed through the WorkRequest schema, so
// a bad row fails loudly here instead of reaching a page. Schemas, constants
// and labels live in src/lib/request-model.ts.

const COLUMNS = `id, title, details, team, priority, status, created_at`;

// Postgres hands back timestamps as Date; the schema wants an ISO string.
function toRequest(row: Row): WorkRequest {
  const createdAt = row.created_at;
  return WorkRequest.parse({
    id: row.id,
    title: row.title,
    details: row.details,
    team: row.team,
    priority: row.priority,
    status: row.status,
    createdAt:
      createdAt instanceof Date
        ? createdAt.toISOString()
        : new Date(String(createdAt)).toISOString(),
  });
}

// An id Postgres can compare with a uuid column. Any other string would make
// the query fail, so it simply matches no request.
const isId = (id: string) => z.uuid().safeParse(id).success;

// Validates the input, then stores and returns the new request.
// Throws a ZodError when the input is invalid: callers that show errors
// should safeParse with NewRequest first.
export async function createRequest(input: unknown): Promise<WorkRequest> {
  const data = NewRequest.parse(input);
  const rows = await query(
    `INSERT INTO requests (id, title, details, team, priority, status, created_at)
     VALUES ($1, $2, $3, $4, $5, 'open', $6)
     RETURNING ${COLUMNS}`,
    [
      crypto.randomUUID(),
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
  filters: RequestFilters = {},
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

// Applies the changes (today, only a new status) and returns the updated
// request, or undefined when no request has that id. Throws a ZodError when
// the changes are invalid.
export async function updateRequest(
  id: string,
  changes: RequestChanges,
): Promise<WorkRequest | undefined> {
  const data = RequestChanges.parse(changes);
  if (!isId(id)) return undefined;
  const rows = await query(
    `UPDATE requests SET status = COALESCE($2, status)
     WHERE id = $1
     RETURNING ${COLUMNS}`,
    [id, data.status ?? null],
  );
  return rows[0] && toRequest(rows[0]);
}

// Deletes every request. For tests only.
export async function clearRequests(): Promise<void> {
  await query("DELETE FROM requests");
}
