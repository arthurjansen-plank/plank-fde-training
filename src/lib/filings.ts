import { z } from "zod";

import { query } from "@/lib/db";

// A write to the ticketing system (a new issue, a comment) made once per
// idempotency key. The caller passes the write and a lookup; this module
// knows nothing about GitHub. The `filings` table holds one claim per
// (kind, key), and the claim's result once the write is made.

export type FilingKind = "issue" | "comment";
export type Filed = { number: number; link: string };
export type Filing =
  | { status: "made"; number: number; link: string }
  | { status: "repeat"; number: number; link: string }
  | { status: "in_flight" };

// A claim without a result older than this is a crashed write.
const STALE_MINUTES = 5;

const ClaimRow = z.object({
  number: z.number().int().nullable(),
  link: z.string().nullable(),
  claimed_at: z.string(),
  stale: z.boolean(),
});

async function record(kind: FilingKind, key: string, filed: Filed) {
  await query(
    "UPDATE filings SET number = $3, link = $4 WHERE kind = $1 AND key = $2",
    [kind, key, filed.number, filed.link],
  );
}

async function release(kind: FilingKind, key: string) {
  await query(
    "DELETE FROM filings WHERE kind = $1 AND key = $2 AND number IS NULL",
    [kind, key],
  );
}

// Runs the write we hold the claim for. A throw may still have reached the
// ticketing system (a lost response), so look before freeing the key.
async function writeClaimed(
  kind: FilingKind,
  key: string,
  write: () => Promise<Filed>,
  find: () => Promise<Filed | undefined>,
): Promise<Filing> {
  let filed: Filed;
  try {
    filed = await write();
  } catch (error) {
    let found: Filed | undefined;
    try {
      found = await find();
    } catch {
      // Unknown whether it landed: keep the claim; it goes stale and is found.
      throw error;
    }
    if (!found) {
      await release(kind, key);
      throw error;
    }
    await record(kind, key, found);
    return { status: "made", ...found };
  }
  await record(kind, key, filed);
  return { status: "made", number: filed.number, link: filed.link };
}

export async function once(
  kind: FilingKind,
  key: string,
  write: () => Promise<Filed>,
  find: () => Promise<Filed | undefined>,
): Promise<Filing> {
  const claimed = await query(
    `INSERT INTO filings (kind, key, number, link, claimed_at)
     VALUES ($1, $2, NULL, NULL, now())
     ON CONFLICT (kind, key) DO NOTHING
     RETURNING kind`,
    [kind, key],
  );
  if (claimed.length > 0) return writeClaimed(kind, key, write, find);

  const rows = await query(
    `SELECT number, link, claimed_at::text AS claimed_at,
            claimed_at < now() - ($3 || ' minutes')::interval AS stale
     FROM filings WHERE kind = $1 AND key = $2`,
    [kind, key, String(STALE_MINUTES)],
  );
  const row = rows[0] ? ClaimRow.parse(rows[0]) : undefined;
  // Released between our insert and our read: the key is free, try again.
  if (!row) return once(kind, key, write, find);
  if (row.number !== null && row.link !== null) {
    return { status: "repeat", number: row.number, link: row.link };
  }
  if (!row.stale) return { status: "in_flight" };

  // A crashed write: one caller takes the claim over.
  const taken = await query(
    `UPDATE filings SET claimed_at = now()
     WHERE kind = $1 AND key = $2 AND number IS NULL
       AND claimed_at::text = $3
     RETURNING kind`,
    [kind, key, row.claimed_at],
  );
  if (taken.length === 0) return { status: "in_flight" };

  const found = await find();
  if (found) {
    await record(kind, key, found);
    return { status: "made", ...found };
  }
  return writeClaimed(kind, key, write, find);
}
