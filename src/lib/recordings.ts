import { io } from "next/cache";
import { z } from "zod";

import { query } from "@/lib/db";

// Recordings attached to a request: what src/lib/video.ts read from each
// video (one note per frame, and the timeline), so whoever picks up the
// ticket sees what happened, and asks about it, without the video. The
// request page lists them, newest first.

export const RecordingScene = z.object({ at: z.number(), text: z.string() });
export const RecordingSpan = z.object({
  from: z.number(),
  to: z.number(),
  text: z.string(),
});

export const Recording = z.object({
  id: z.uuid(),
  requestId: z.uuid(),
  name: z.string().min(1).max(200),
  seconds: z.number().nonnegative(),
  scenes: z.array(RecordingScene),
  summary: z.array(RecordingSpan),
  createdAt: z.date(),
});
export type Recording = z.infer<typeof Recording>;

export const NewRecording = Recording.pick({
  name: true,
  seconds: true,
  scenes: true,
  summary: true,
});
export type NewRecording = z.infer<typeof NewRecording>;

// jsonb comes back parsed from pg and PGlite; a string is parsed here.
const json = (value: unknown) =>
  typeof value === "string" ? JSON.parse(value) : value;

function toRecording(row: Record<string, unknown>): Recording {
  return Recording.parse({
    id: row.id,
    requestId: row.request_id,
    name: row.name,
    seconds: Number(row.seconds),
    scenes: json(row.scenes),
    summary: json(row.summary),
    createdAt: new Date(String(row.created_at)),
  });
}

const COLUMNS = "id, request_id, name, seconds, scenes, summary, created_at";

// Attaches a read recording to a request. Throws when the request doesn't
// exist (the foreign key), so a recording never points at nothing.
export async function saveRecording(
  requestId: string,
  input: NewRecording,
): Promise<Recording> {
  const { name, seconds, scenes, summary } = NewRecording.parse(input);
  const rows = await query(
    `INSERT INTO recordings (id, request_id, name, seconds, scenes, summary, created_at)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7)
     RETURNING ${COLUMNS}`,
    [
      crypto.randomUUID(),
      requestId,
      name,
      seconds,
      JSON.stringify(scenes),
      JSON.stringify(summary),
      new Date().toISOString(),
    ],
  );
  return toRecording(rows[0]);
}

// A request's recordings, newest first. Reads at request time.
export async function listRecordings(requestId: string): Promise<Recording[]> {
  await io();
  if (!z.uuid().safeParse(requestId).success) return [];
  const rows = await query(
    `SELECT ${COLUMNS} FROM recordings
     WHERE request_id = $1
     ORDER BY created_at DESC, seq DESC`,
    [requestId],
  );
  return rows.map(toRecording);
}

// One recording, or undefined when there is none with that id.
export async function getRecording(id: string): Promise<Recording | undefined> {
  await io();
  if (!z.uuid().safeParse(id).success) return undefined;
  const rows = await query(`SELECT ${COLUMNS} FROM recordings WHERE id = $1`, [
    id,
  ]);
  return rows[0] ? toRecording(rows[0]) : undefined;
}
