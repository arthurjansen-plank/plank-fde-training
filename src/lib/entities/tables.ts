// Generated from content/entities/ by npm run generate. Do not edit.
export const TABLES: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS locations (
  seq bigint GENERATED ALWAYS AS IDENTITY,
  id uuid PRIMARY KEY,
  "name" text NOT NULL,
  "city" text NOT NULL,
  "kind" text,
  "opened_on" date,
  "docks" double precision,
  created_at timestamptz NOT NULL
);`,
  `CREATE TABLE IF NOT EXISTS vendors (
  seq bigint GENERATED ALWAYS AS IDENTITY,
  id uuid PRIMARY KEY,
  "name" text NOT NULL,
  "email" text NOT NULL,
  "phone" text,
  "category" text,
  "active" boolean NOT NULL,
  "notes" text,
  created_at timestamptz NOT NULL
);`,
];
