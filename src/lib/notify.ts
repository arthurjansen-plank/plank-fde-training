import { io } from "next/cache";
import { z } from "zod";

import { query } from "@/lib/db";

// The outbox: every message WorkBot sends a person, kept as a row. There is
// no mail or chat behind it yet, so a page lists them; sending one for real
// would read from here.

export const Notification = z.object({
  id: z.uuid(),
  // Who it is for: a person's id, or a group such as "reviewers".
  recipient: z.string().min(1).max(200),
  message: z.string().min(1).max(1000),
  // Where in WorkBot it points, as a path ("/requests/<id>"): never another
  // site, not even through "//host", "/\host" or "/<tab>/host" (browsers
  // drop tabs and newlines), so only printable characters, no spaces.
  link: z
    .string()
    .regex(/^\/(?![/\\])[\x21-\x7e]*$/, "A link is a path inside WorkBot.")
    .max(500),
  createdAt: z.date(),
});
export type Notification = z.infer<typeof Notification>;

const COLUMNS = "id, recipient, message, link, created_at";

// A message is cut to fit rather than refused: a workflow step must not fail
// on every retry for its length.
// The cut never splits an emoji (a surrogate pair) in two.
function clip(text: string): string {
  if (text.length <= 1000) return text;
  const cut = text.slice(0, 999);
  return `${/[\uD800-\uDBFF]$/.test(cut) ? cut.slice(0, -1) : cut}…`;
}

function toNotification(row: Record<string, unknown>): Notification {
  return Notification.parse({
    id: row.id,
    recipient: row.recipient,
    message: row.message,
    link: row.link,
    createdAt: new Date(String(row.created_at)),
  });
}

// Keeps a message for `recipient`. With a `key`, the same key twice keeps
// one message: a workflow step that runs again doesn't send it twice.
export async function notify(
  recipient: string,
  message: string,
  link: string,
  key?: string,
): Promise<Notification> {
  const input = Notification.pick({
    recipient: true,
    message: true,
    link: true,
  }).parse({ recipient, message: clip(message), link });
  const rows = await query(
    `INSERT INTO notifications (id, recipient, message, link, key, created_at)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (key) DO UPDATE SET key = notifications.key
     RETURNING ${COLUMNS}`,
    [
      crypto.randomUUID(),
      input.recipient,
      input.message,
      input.link,
      key ?? null,
      new Date().toISOString(),
    ],
  );
  return toNotification(rows[0]);
}

// The newest first. Reads at request time.
export async function listNotifications(limit = 50): Promise<Notification[]> {
  await io();
  const rows = await query(
    `SELECT ${COLUMNS} FROM notifications
     ORDER BY created_at DESC, seq DESC LIMIT $1`,
    [limit],
  );
  return rows.map(toNotification);
}
