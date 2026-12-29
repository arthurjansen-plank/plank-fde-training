// Generated from content/entities/location.json by npm run generate. Do not edit.
import { io } from "next/cache";
import { z } from "zod";

import { query, type Row } from "@/lib/db";

export const Location = z.object({
  id: z.uuid(),
  name: z.string(),
  city: z.string(),
  kind: z.enum(["warehouse", "office", "store"]).nullable(),
  openedOn: z.string().nullable(),
  docks: z.number().nullable(),
  createdAt: z.string(),
});
export type Location = z.infer<typeof Location>;

export const NewLocation = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name is required")
    .max(120, "Name can have at most 120 characters"),
  city: z
    .string()
    .trim()
    .min(1, "City is required")
    .max(80, "City can have at most 80 characters"),
  kind: z.enum(["warehouse", "office", "store"]).default("warehouse"),
  openedOn: z.iso
    .date()
    .refine((date) => !date.startsWith("0000"))
    .optional(),
  docks: z.number().optional(),
});
export type NewLocation = z.input<typeof NewLocation>;

const COLUMNS = `id,
  "name" AS "name",
  "city" AS "city",
  "kind" AS "kind",
  to_char("opened_on", 'YYYY-MM-DD') AS "openedOn",
  "docks" AS "docks",
  to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "createdAt"`;

const toLocation = (row: Row): Location => Location.parse(row);

// The newest first. Reads at request time.
export async function listLocations(limit = 100): Promise<Location[]> {
  await io();
  const rows = await query(
    `SELECT ${COLUMNS} FROM locations
     ORDER BY created_at DESC, seq DESC LIMIT $1`,
    [limit],
  );
  return rows.map(toLocation);
}

// Validates the input, then stores and returns the new record. Throws a
// ZodError when the input is invalid.
export async function createLocation(input: unknown): Promise<Location> {
  const data = NewLocation.parse(input);
  const rows = await query(
    `INSERT INTO locations (id, "name", "city", "kind", "opened_on", "docks", created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING ${COLUMNS}`,
    [
      crypto.randomUUID(),
      data.name,
      data.city,
      data.kind ?? null,
      data.openedOn ?? null,
      data.docks ?? null,
      new Date().toISOString(),
    ],
  );
  return toLocation(rows[0]);
}
