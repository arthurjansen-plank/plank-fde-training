import { io } from "next/cache";
import { z } from "zod";

import { query } from "@/lib/db";
import { SYSTEM_PROMPT } from "@/lib/system-prompt";

// Prompts as versions in the database, so one can change without a deploy.
// Each version has a share of the traffic: a new one starts at 0, two at
// 50/50 are an A/B test, and 100 on the old one rolls back. A person always
// gets the same version, because it follows from a hash of who they are.

export const SYSTEM = "workbot/system";

// Version 1 of each prompt: the text in the code.
const SEEDS = { [SYSTEM]: SYSTEM_PROMPT };
export type PromptName = keyof typeof SEEDS;

export const MAX_PROMPT_CHARS = 20_000;
export const MAX_NOTE_CHARS = 200;

const PromptVersion = z.object({
  version: z.number(),
  text: z.string(),
  note: z.string(),
  share: z.number(),
  createdAt: z.coerce.date(),
});
export type PromptVersion = z.infer<typeof PromptVersion>;

// Every version of a prompt, the oldest first. The first read of all writes
// version 1 from the code, with all the traffic; two at once write one.
export async function versions(name: PromptName): Promise<PromptVersion[]> {
  await io();
  const read = () =>
    query(
      `SELECT version, text, note, share, created_at AS "createdAt"
       FROM prompts WHERE name = $1 ORDER BY version`,
      [name],
    );
  let rows = await read();
  if (rows.length === 0) {
    await query(
      `INSERT INTO prompts (name, version, text, note, share, created_at)
       VALUES ($1, 1, $2, 'From the code', 100, $3)
       ON CONFLICT (name, version) DO NOTHING`,
      [name, SEEDS[name], new Date().toISOString()],
    );
    rows = await read();
  }
  return z.array(PromptVersion).parse(rows);
}

export const NewVersion = z.object({
  text: z
    .string()
    .trim()
    .min(1, "Write the prompt.")
    .max(MAX_PROMPT_CHARS, `At most ${MAX_PROMPT_CHARS} characters.`),
  note: z
    .string()
    .trim()
    .min(1, "Say what changed.")
    .max(MAX_NOTE_CHARS, `At most ${MAX_NOTE_CHARS} characters.`),
});

// Adds a version with no traffic, and returns its number.
export async function addVersion(
  name: PromptName,
  text: string,
  note: string,
): Promise<number> {
  const input = NewVersion.parse({ text, note });
  // Version 1 must be there first: it has the traffic.
  await versions(name);
  const [row] = await query(
    `INSERT INTO prompts (name, version, text, note, share, created_at)
     SELECT $1::text, max(version) + 1, $2::text, $3::text, 0, $4::timestamptz
     FROM prompts WHERE name = $1::text
     RETURNING version`,
    [name, input.text, input.note, new Date().toISOString()],
  );
  return Number(row.version);
}

// A split that can't be saved, with a message a person can act on.
export class SplitError extends Error {}

// Saves the whole split in one statement: { 1: 50, 2: 50 }. A version left
// out gets 0. Throws a SplitError unless the shares add up to 100.
export async function setShares(
  name: PromptName,
  shares: Record<number, number>,
): Promise<void> {
  const entries = Object.entries(shares).map(
    ([version, share]) => [Number(version), share] as const,
  );
  if (!entries.every(([, s]) => Number.isInteger(s) && s >= 0 && s <= 100)) {
    throw new SplitError("Each share is a whole number from 0 to 100.");
  }
  // "1" and "01" are two keys but one version: two VALUES rows would make
  // the UPDATE fail.
  const twice = entries.find(
    ([version], i) => entries.findIndex(([v]) => v === version) !== i,
  );
  if (twice) throw new SplitError(`Version ${twice[0]} is named twice.`);
  const total = entries.reduce((sum, [, share]) => sum + share, 0);
  if (total !== 100) {
    throw new SplitError(`The shares add up to ${total}, not 100.`);
  }
  const known = new Set((await versions(name)).map((v) => v.version));
  const unknown = entries.find(([version]) => !known.has(version));
  if (unknown) throw new SplitError(`There is no version ${unknown[0]}.`);
  await query(
    `UPDATE prompts SET share = coalesce(
       (SELECT s.share FROM (VALUES ${entries
         .map((_, i) => `($${2 * i + 2}::int, $${2 * i + 3}::int)`)
         .join(", ")}) AS s (version, share)
        WHERE s.version = prompts.version), 0)
     WHERE name = $1`,
    [name, ...entries.flat()],
  );
}

// The version a label names ("workbot/system@2"), whatever its share: the
// eval scores one before it gets traffic. Throws when there is none.
export async function promptAt(
  label: string,
): Promise<{ text: string; label: string }> {
  const all = await versions(SYSTEM);
  const found = all.find(({ version }) => label === `${SYSTEM}@${version}`);
  if (!found) {
    throw new Error(
      `There is no prompt "${label}". There is: ${all.map(({ version }) => `${SYSTEM}@${version}`).join(", ")}.`,
    );
  }
  return { text: found.text, label };
}

// Where a person falls in the traffic, from 0 to 99: the FNV-1a hash of who
// they are. The name is hashed too, so two prompts split people differently.
export function bucketOf(name: string, tenant: string): number {
  let hash = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(`${name}:${tenant}`)) {
    hash = Math.imul(hash ^ byte, 0x01000193);
  }
  return (hash >>> 0) % 100;
}

// How long a reply waits for its prompt before it uses the one in the code.
const PROMPT_TIMEOUT_MS = 1_500;

// The version this person gets, and its label for the traces
// ("workbot/system@2"). Never throws: when the database fails or stalls, the
// reply goes on with the prompt in the code, labelled "@code".
export async function promptOf(
  name: PromptName,
  tenant: string,
  timeoutMs = PROMPT_TIMEOUT_MS,
): Promise<{ text: string; label: string }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`no answer in ${timeoutMs} ms`)),
      timeoutMs,
    );
  });
  try {
    const all = await Promise.race([versions(name), late]);
    const bucket = bucketOf(name, tenant);
    let upTo = 0;
    for (const { version, text, share } of all) {
      upTo += share;
      if (bucket < upTo) return { text, label: `${name}@${version}` };
    }
    throw new Error(`the shares add up to ${upTo}`);
  } catch (error) {
    console.error(`Prompts: ${name} comes from the code this time:`, error);
    return { text: SEEDS[name], label: `${name}@code` };
  } finally {
    clearTimeout(timer);
  }
}
