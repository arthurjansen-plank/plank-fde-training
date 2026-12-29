-- Generated from content/entities/location.json by npm run generate. Do not edit.
CREATE TABLE IF NOT EXISTS locations (
  seq bigint GENERATED ALWAYS AS IDENTITY,
  id uuid PRIMARY KEY,
  "name" text NOT NULL,
  "city" text NOT NULL,
  "kind" text,
  "opened_on" date,
  "docks" double precision,
  created_at timestamptz NOT NULL
);
