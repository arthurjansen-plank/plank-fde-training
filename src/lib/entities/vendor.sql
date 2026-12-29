-- Generated from content/entities/vendor.json by npm run generate. Do not edit.
CREATE TABLE IF NOT EXISTS vendors (
  seq bigint GENERATED ALWAYS AS IDENTITY,
  id uuid PRIMARY KEY,
  "name" text NOT NULL,
  "email" text NOT NULL,
  "phone" text,
  "category" text,
  "active" boolean NOT NULL,
  "notes" text,
  created_at timestamptz NOT NULL
);
