import { z } from "zod";

import { query, type Row } from "@/lib/db";

// Notes WorkBot saves when an employee asks it to remember something, kept
// in the `notes` table (src/lib/schema.ts) so they outlive the chat.

export const Note = z.object({
  id: z.uuid(),
  text: z.string(),
  createdAt: z.iso.datetime(),
});
export type Note = z.infer<typeof Note>;

export const NOTE_MAX_LENGTH = 2000;

const COLUMNS = `id, text,
  to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "createdAt"`;

const toNote = (row: Row): Note => Note.parse(row);

export async function saveNote(text: string): Promise<Note> {
  const rows = await query(
    `INSERT INTO notes (id, text, created_at) VALUES ($1, $2, $3)
     RETURNING ${COLUMNS}`,
    [crypto.randomUUID(), text, new Date().toISOString()],
  );
  return toNote(rows[0]);
}

// Newest first.
export async function listNotes(limit = 20): Promise<Note[]> {
  const rows = await query(
    `SELECT ${COLUMNS} FROM notes ORDER BY created_at DESC, seq DESC LIMIT $1`,
    [limit],
  );
  return rows.map(toNote);
}

// For tests: empties the table.
export async function clearNotes(): Promise<void> {
  await query("DELETE FROM notes");
}
