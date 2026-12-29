// Generated from content/entities/vendor.json by npm run generate. Do not edit.
import { io } from "next/cache";
import { z } from "zod";

import { query, type Row } from "@/lib/db";

export const Vendor = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.string(),
  phone: z.string().nullable(),
  category: z
    .enum(["supplies", "services", "software", "logistics"])
    .nullable(),
  active: z.boolean(),
  notes: z.string().nullable(),
  createdAt: z.string(),
});
export type Vendor = z.infer<typeof Vendor>;

export const NewVendor = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name is required")
    .max(120, "Name can have at most 120 characters"),
  email: z.string().trim().pipe(z.email().max(254)),
  phone: z
    .string()
    .trim()
    .max(40, "Phone can have at most 40 characters")
    .optional(),
  category: z
    .enum(["supplies", "services", "software", "logistics"])
    .default("supplies"),
  active: z.boolean().default(true),
  notes: z
    .string()
    .trim()
    .max(2000, "Notes can have at most 2000 characters")
    .optional(),
});
export type NewVendor = z.input<typeof NewVendor>;

const COLUMNS = `id,
  "name" AS "name",
  "email" AS "email",
  "phone" AS "phone",
  "category" AS "category",
  "active" AS "active",
  "notes" AS "notes",
  to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "createdAt"`;

const toVendor = (row: Row): Vendor => Vendor.parse(row);

// The newest first. Reads at request time.
export async function listVendors(limit = 100): Promise<Vendor[]> {
  await io();
  const rows = await query(
    `SELECT ${COLUMNS} FROM vendors
     ORDER BY created_at DESC, seq DESC LIMIT $1`,
    [limit],
  );
  return rows.map(toVendor);
}

// Validates the input, then stores and returns the new record. Throws a
// ZodError when the input is invalid.
export async function createVendor(input: unknown): Promise<Vendor> {
  const data = NewVendor.parse(input);
  const rows = await query(
    `INSERT INTO vendors (id, "name", "email", "phone", "category", "active", "notes", created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING ${COLUMNS}`,
    [
      crypto.randomUUID(),
      data.name,
      data.email,
      data.phone ?? null,
      data.category ?? null,
      data.active,
      data.notes ?? null,
      new Date().toISOString(),
    ],
  );
  return toVendor(rows[0]);
}
