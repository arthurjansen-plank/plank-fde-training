import { io } from "next/cache";
import { z } from "zod";

import { query } from "@/lib/db";
import { KINDS } from "@/lib/document-model";
import { MAX_FILE_BYTES, sniff } from "@/lib/documents";
import { MEDIA_TYPES, type Source } from "@/lib/extract";

// The inbox: documents on their way through the approval workflow
// (src/inngest/document-approval.ts), one row each. The row keeps the file
// itself, so a run that resumes hours later reads the same bytes, and each
// step writes its outcome to it, so a page shows where every document is.
//
//   received ──▶ extracted ──▶ awaiting_review ──▶ stored
//                    │                │ ╲
//                    └────────────────┼──▶ stored    rejected, expired
//   any step that keeps failing ──▶ failed

// The page that lists them, where the messages to reviewers point.
export const INBOX_PAGE = "/admin/inbox";

export const INBOX_STATUSES = [
  "received",
  "extracted",
  "awaiting_review",
  "stored",
  "rejected",
  "expired",
  "failed",
] as const;

// A row without its bytes: what the pages and the workflow read.
export const InboxItem = z.object({
  id: z.uuid(),
  name: z.string().min(1).max(200),
  mediaType: z.enum(MEDIA_TYPES),
  // Who sent it; told when it is filed.
  uploader: z.string().min(1),
  status: z.enum(INBOX_STATUSES),
  kind: z.enum(KINDS).nullable(),
  record: z.record(z.string(), z.unknown()).nullable(),
  confidence: z.record(z.string(), z.number()).nullable(),
  review: z.array(z.string()).nullable(),
  requestId: z.uuid().nullable(),
  error: z.string().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
});
export type InboxItem = z.infer<typeof InboxItem>;

// What a step may change on a row. A key left out keeps its column; no step
// ever clears one.
export const ItemUpdate = z
  .strictObject({
    status: z.enum(INBOX_STATUSES),
    kind: z.enum(KINDS),
    record: z.record(z.string(), z.unknown()),
    confidence: z.record(z.string(), z.number()),
    review: z.array(z.string()),
    requestId: z.uuid(),
    error: z.string(),
  })
  .partial();
export type ItemUpdate = z.infer<typeof ItemUpdate>;

const NewItem = z.object({
  name: z.string().trim().min(1).max(200),
  data: z
    .custom<Uint8Array>((value) => value instanceof Uint8Array)
    .refine((bytes) => bytes.length > 0, "The file is empty.")
    .refine(
      (bytes) => bytes.length <= MAX_FILE_BYTES,
      `The file is larger than ${MAX_FILE_BYTES / 1024 / 1024} MB.`,
    ),
  uploader: z.string().min(1).max(200),
});

const COLUMNS =
  "id, name, media_type, uploader, status, kind, record, confidence, review, request_id, error, created_at, updated_at";

// jsonb comes back parsed from pg and PGlite; a string is parsed here.
const json = (value: unknown) =>
  typeof value === "string" ? JSON.parse(value) : value;

function toItem(row: Record<string, unknown>): InboxItem {
  return InboxItem.parse({
    id: row.id,
    name: row.name,
    mediaType: row.media_type,
    uploader: row.uploader,
    status: row.status,
    kind: row.kind,
    record: json(row.record),
    confidence: json(row.confidence),
    review: json(row.review),
    requestId: row.request_id,
    error: row.error,
    createdAt: new Date(String(row.created_at)),
    updatedAt: new Date(String(row.updated_at)),
  });
}

// Keeps a file in the inbox, received. What it is comes from its bytes
// (sniff), never from its name or a caller's type; a file that isn't a PDF,
// PNG, JPEG or WebP, or is over 10 MB, is refused.
export async function receive(
  input: z.input<typeof NewItem>,
): Promise<InboxItem> {
  const { name, data, uploader } = NewItem.parse(input);
  const mediaType = sniff(data);
  if (!mediaType) throw new Error("Send a PDF, PNG, JPEG or WebP file.");
  const now = new Date().toISOString();
  const rows = await query(
    `INSERT INTO inbox (id, name, media_type, bytes, uploader, status, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, 'received', $6, $6)
     RETURNING ${COLUMNS}`,
    [crypto.randomUUID(), name, mediaType, data, uploader, now],
  );
  return toItem(rows[0]);
}

// Takes rows back out: a batch whose events couldn't be sent would otherwise
// wait for a run that never starts.
export async function discard(ids: string[]): Promise<void> {
  await query("DELETE FROM inbox WHERE id = ANY($1::uuid[])", [ids]);
}

// A row's file, as the extraction engine reads it. Throws when there is no
// such row: the workflow can't go on without its document.
export async function fileOf(id: string): Promise<Source> {
  const rows = await query(
    "SELECT media_type, bytes FROM inbox WHERE id = $1",
    [id],
  );
  if (!rows[0]) throw new Error(`No inbox item ${id}.`);
  return {
    kind: "file",
    mediaType: z.enum(MEDIA_TYPES).parse(rows[0].media_type),
    data: new Uint8Array(z.instanceof(Uint8Array).parse(rows[0].bytes)),
  };
}

export async function getItem(id: string): Promise<InboxItem | undefined> {
  if (!z.uuid().safeParse(id).success) return undefined;
  const rows = await query(`SELECT ${COLUMNS} FROM inbox WHERE id = $1`, [id]);
  return rows[0] ? toItem(rows[0]) : undefined;
}

// Writes a step's outcome to its row. Throws when there is no such row.
export async function updateItem(
  id: string,
  changes: ItemUpdate,
): Promise<InboxItem> {
  const patch = ItemUpdate.parse(changes);
  const asJson = (value: unknown) =>
    value === undefined ? null : JSON.stringify(value);
  const rows = await query(
    `UPDATE inbox SET
       updated_at = $2,
       status     = COALESCE($3, status),
       kind       = COALESCE($4, kind),
       record     = COALESCE($5::jsonb, record),
       confidence = COALESCE($6::jsonb, confidence),
       review     = COALESCE($7::jsonb, review),
       request_id = COALESCE($8::uuid, request_id),
       error      = COALESCE($9, error)
     WHERE id = $1 RETURNING ${COLUMNS}`,
    [
      id,
      new Date().toISOString(),
      patch.status ?? null,
      patch.kind ?? null,
      asJson(patch.record),
      asJson(patch.confidence),
      asJson(patch.review),
      patch.requestId ?? null,
      patch.error ?? null,
    ],
  );
  if (!rows[0]) throw new Error(`No inbox item ${id}.`);
  return toItem(rows[0]);
}

// The newest rows first. Reads at request time.
export async function listInbox(limit = 50): Promise<InboxItem[]> {
  await io();
  const rows = await query(
    `SELECT ${COLUMNS} FROM inbox ORDER BY created_at DESC, seq DESC LIMIT $1`,
    [limit],
  );
  return rows.map(toItem);
}

// The rows that have waited for a reviewer longer than `hours`, oldest
// first: the reminders' list. 100 at most: each becomes a step of one run,
// and Inngest stops a run at 1,000.
export async function waitingSince(hours: number): Promise<InboxItem[]> {
  const before = new Date(Date.now() - hours * 3_600_000).toISOString();
  const rows = await query(
    `SELECT ${COLUMNS} FROM inbox
     WHERE status = 'awaiting_review' AND updated_at < $1
     ORDER BY updated_at, seq LIMIT 100`,
    [before],
  );
  return rows.map(toItem);
}

// Whether a run is reading the document now, so its row will change soon. One
// that stood still for 10 minutes is stuck: no engine is running.
export function isMoving(
  { status, updatedAt }: InboxItem,
  now = Date.now(),
): boolean {
  return (
    (status === "received" || status === "extracted") &&
    now - updatedAt.getTime() < 10 * 60_000
  );
}
