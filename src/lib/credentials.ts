import { z } from "zod";

import { config } from "@/lib/config";
import { query } from "@/lib/db";
import { fingerprint, open, seal, type SecretKeys } from "@/lib/secrets";

// A user's own token for another system, one per provider. The `credentials`
// table holds it sealed (src/lib/secrets.ts); it is opened only for the call
// that needs it.

const CredentialRow = z.object({
  user_id: z.string(),
  provider: z.string(),
  sealed: z.string(),
  fingerprint: z.string(),
});

export async function saveCredential(
  userId: string,
  provider: string,
  token: string,
): Promise<void> {
  const box = seal(token);
  await query(
    `INSERT INTO credentials (user_id, provider, sealed, fingerprint)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (user_id, provider) DO UPDATE
     SET sealed = $3, fingerprint = $4, updated_at = now()`,
    [userId, provider, box.sealed, box.fingerprint],
  );
}

export async function withCredential<T>(
  userId: string,
  provider: string,
  fn: (token: string) => Promise<T>,
): Promise<T | null> {
  const [found] = await query(
    `SELECT user_id, provider, sealed, fingerprint FROM credentials
     WHERE user_id = $1 AND provider = $2`,
    [userId, provider],
  );
  if (!found) return null;
  const row = CredentialRow.parse(found);
  return fn(open(row.sealed, row.fingerprint));
}

export async function revokeCredential(
  userId: string,
  provider: string,
): Promise<void> {
  await query("DELETE FROM credentials WHERE user_id = $1 AND provider = $2", [
    userId,
    provider,
  ]);
}

// Seals under the current key every token another key sealed. `kept` counts the
// rows left as they were. A token no key opens stops the run with an error, so
// the previous key is never dropped in the belief that everything moved.
export async function reseal(keys: SecretKeys = config.secrets) {
  if (!keys.key) throw new Error("SECRETS_KEY is not set");
  const current = fingerprint(keys.key);
  const rows = z
    .array(CredentialRow)
    .parse(
      await query(
        "SELECT user_id, provider, sealed, fingerprint FROM credentials",
      ),
    );
  let moved = 0;
  for (const row of rows) {
    if (row.fingerprint === current) continue;
    const box = seal(open(row.sealed, row.fingerprint, keys), keys);
    // Matching the old value leaves a token saved or revoked meanwhile alone.
    const updated = await query(
      `UPDATE credentials SET sealed = $4, fingerprint = $5, updated_at = now()
       WHERE user_id = $1 AND provider = $2 AND sealed = $3
       RETURNING user_id`,
      [row.user_id, row.provider, row.sealed, box.sealed, box.fingerprint],
    );
    moved += updated.length;
  }
  return { moved, kept: rows.length - moved };
}
