// The database schema. src/lib/db.ts runs it every time it connects, so each
// statement must be safe to run again (IF NOT EXISTS). To change a table, add
// a new idempotent statement below; never edit one that has already run.
// The generated entities' tables (content/entities/, npm run generate) follow.

import { TABLES } from "@/lib/entities/tables";

export const SCHEMA = `
-- One run at a time: 2 servers starting together would otherwise deadlock on
-- the table locks at the end. Held until the run's transaction ends.
SELECT pg_advisory_xact_lock(hashtext('workbot_schema'));

CREATE TABLE IF NOT EXISTS requests (
  seq        bigint GENERATED ALWAYS AS IDENTITY,
  id         uuid PRIMARY KEY,
  title      text NOT NULL,
  details    text NOT NULL DEFAULT '',
  team       text NOT NULL,
  priority   text NOT NULL,
  status     text NOT NULL,
  created_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS requests_newest_first
  ON requests (created_at DESC, seq DESC);

CREATE TABLE IF NOT EXISTS notes (
  seq        bigint GENERATED ALWAYS AS IDENTITY,
  id         uuid PRIMARY KEY,
  text       text NOT NULL,
  created_at timestamptz NOT NULL
);

-- What the web chat learned about each visitor (src/lib/memory.ts). The
-- same sentence twice is one memory, whatever its kind.
CREATE TABLE IF NOT EXISTS memories (
  seq        bigint GENERATED ALWAYS AS IDENTITY,
  id         uuid PRIMARY KEY,
  visitor    text NOT NULL,
  kind       text NOT NULL,
  text       text NOT NULL,
  created_at timestamptz NOT NULL,
  UNIQUE (visitor, text)
);

-- The knowledge base, one row per ## section of a document
-- (src/lib/knowledge.ts), rebuilt by indexKnowledge. words is the indexed
-- form of the text for word search; embedding (pgvector) is filled only
-- when an embedder built the index, and embedding_model says which one.
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS chunks (
  id              text PRIMARY KEY,
  path            text NOT NULL,
  section         text NOT NULL,
  title           text NOT NULL,
  heading         text NOT NULL,
  text            text NOT NULL,
  words           tsvector NOT NULL,
  embedding       vector(1024),
  embedding_model text
);

CREATE INDEX IF NOT EXISTS chunks_words ON chunks USING gin (words);
CREATE INDEX IF NOT EXISTS chunks_section ON chunks (section);

-- The research analyst's reports on a request (src/lib/reports.ts). Each
-- Investigate adds one; the page shows the latest. findings is the list the
-- agents saved, each { text, source }. Deleting a request deletes its reports.
CREATE TABLE IF NOT EXISTS reports (
  seq        bigint GENERATED ALWAYS AS IDENTITY,
  id         uuid PRIMARY KEY,
  request_id uuid NOT NULL REFERENCES requests (id) ON DELETE CASCADE,
  report     text NOT NULL,
  findings   jsonb NOT NULL,
  dollars    double precision NOT NULL,
  created_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS reports_latest
  ON reports (request_id, created_at DESC, seq DESC);

-- Recordings attached to a request (src/lib/recordings.ts), read once into
-- frame notes (scenes: [{ at, text }]) and a timeline (summary: [{ from, to,
-- text }]). Questions are answered from the notes, so the video itself isn't
-- kept. Deleting a request deletes its recordings.
CREATE TABLE IF NOT EXISTS recordings (
  seq        bigint GENERATED ALWAYS AS IDENTITY,
  id         uuid PRIMARY KEY,
  request_id uuid NOT NULL REFERENCES requests (id) ON DELETE CASCADE,
  name       text NOT NULL,
  seconds    double precision NOT NULL,
  scenes     jsonb NOT NULL,
  summary    jsonb NOT NULL,
  created_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS recordings_by_request
  ON recordings (request_id, created_at DESC, seq DESC);

-- Documents a request was filed from (src/lib/documents.ts): the kind, the
-- record the model read (data), its confidence per field, and the fields a
-- person should check (review). The file itself isn't kept. Deleting a
-- request deletes its documents.
CREATE TABLE IF NOT EXISTS documents (
  seq        bigint GENERATED ALWAYS AS IDENTITY,
  id         uuid PRIMARY KEY,
  request_id uuid NOT NULL REFERENCES requests (id) ON DELETE CASCADE,
  kind       text NOT NULL,
  name       text NOT NULL,
  data       jsonb NOT NULL,
  confidence jsonb NOT NULL,
  review     jsonb NOT NULL,
  created_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS documents_by_request
  ON documents (request_id, created_at DESC, seq DESC);

-- Documents waiting their turn in the approval workflow
-- (src/inngest/document-approval.ts), one row each (src/lib/inbox.ts): the
-- file itself (bytes), where it stands (status), what was read from it and
-- the request it became. Each step of the workflow writes its outcome here.
CREATE TABLE IF NOT EXISTS inbox (
  seq        bigint GENERATED ALWAYS AS IDENTITY,
  id         uuid PRIMARY KEY,
  name       text NOT NULL,
  media_type text NOT NULL,
  bytes      bytea NOT NULL,
  uploader   text NOT NULL,
  status     text NOT NULL,
  kind       text,
  record     jsonb,
  confidence jsonb,
  review     jsonb,
  request_id uuid REFERENCES requests (id) ON DELETE SET NULL,
  error      text,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS inbox_by_time ON inbox (created_at DESC, seq DESC);

-- The reminders' question: which reviews have waited longest (waitingSince).
CREATE INDEX IF NOT EXISTS inbox_waiting
  ON inbox (updated_at) WHERE status = 'awaiting_review';

-- The outbox (src/lib/notify.ts): every message WorkBot sends a person, one
-- row each, kept so a page shows them instead of mail or chat.
CREATE TABLE IF NOT EXISTS notifications (
  seq        bigint GENERATED ALWAYS AS IDENTITY,
  id         uuid PRIMARY KEY,
  recipient  text NOT NULL,
  message    text NOT NULL,
  link       text NOT NULL,
  -- Set when a message must go once (a workflow step that may run again).
  key        text UNIQUE,
  created_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS notifications_by_time
  ON notifications (created_at DESC, seq DESC);

-- One row per model call (src/lib/tracing.ts): whom it served (caller), what
-- for (name), which prompt version, its tokens, dollars and time. Never the
-- text of the call. dollars is null when
-- unknown: a model with no listed price, or a call cut short.
CREATE TABLE IF NOT EXISTS traces (
  seq     bigint GENERATED ALWAYS AS IDENTITY,
  at      timestamptz NOT NULL,
  caller  text NOT NULL,
  name    text NOT NULL,
  prompt  text,
  model   text NOT NULL,
  input   integer NOT NULL,
  output  integer NOT NULL,
  cached  integer NOT NULL,
  dollars double precision,
  ms      integer,
  ok      boolean NOT NULL,
  error   text
);

CREATE INDEX IF NOT EXISTS traces_by_time ON traces (at DESC, seq DESC);

-- caller was named tenant. A database made before that renames its column once.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = current_schema()
               AND table_name = 'traces' AND column_name = 'tenant')
    AND NOT EXISTS (SELECT 1 FROM information_schema.columns
                    WHERE table_schema = current_schema()
                      AND table_name = 'traces' AND column_name = 'caller')
  THEN
    ALTER TABLE traces RENAME COLUMN tenant TO caller;
  END IF;
END $$;

-- The versions of each prompt (src/lib/prompts.ts): its text, why it was
-- written (note) and its share of the traffic in percent. The shares of one
-- name add up to 100.
CREATE TABLE IF NOT EXISTS prompts (
  name       text NOT NULL,
  version    integer NOT NULL,
  text       text NOT NULL,
  note       text NOT NULL,
  share      integer NOT NULL CHECK (share BETWEEN 0 AND 100),
  created_at timestamptz NOT NULL,
  PRIMARY KEY (name, version)
);

-- A copy of a ticketing system's issues (src/lib/tickets.ts), so the assistant
-- searches a table instead of waiting on GitHub.
-- labels is a jsonb array of names. syncs says when each source was last
-- pulled, and filings (nothing writes it yet) claims a filing once per key.
CREATE TABLE IF NOT EXISTS tickets (
  id         text PRIMARY KEY,
  source     text NOT NULL,
  number     integer NOT NULL,
  title      text NOT NULL,
  body       text NOT NULL DEFAULT '',
  state      text NOT NULL,
  assignee   text,
  labels     jsonb NOT NULL DEFAULT '[]'::jsonb,
  link       text NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS tickets_by_source
  ON tickets (source, updated_at DESC);

-- One shape for every source (src/lib/unified.ts): id is now
-- <provider>:<id at the source>, such as github:owner/repo#number, and a
-- ticket may have no number. raw is the provider's record, whole.
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS team text;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS team_rule text;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS raw jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS received_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE tickets ALTER COLUMN number DROP NOT NULL;

-- Old ids (no colon) get their source's prefix. An old row already pulled
-- again under its new id is dropped first, so the update can't collide.
DELETE FROM tickets WHERE id NOT LIKE '%:%'
  AND EXISTS (SELECT 1 FROM tickets AS t WHERE t.id = 'github:' || tickets.id);
UPDATE tickets SET id = 'github:' || id WHERE id NOT LIKE '%:%';

CREATE TABLE IF NOT EXISTS syncs (
  source    text PRIMARY KEY,
  pulled_at timestamptz NOT NULL,
  count     integer NOT NULL
);

CREATE TABLE IF NOT EXISTS filings (
  kind       text NOT NULL,
  key        text NOT NULL,
  number     integer,
  link       text,
  claimed_at timestamptz NOT NULL,
  PRIMARY KEY (kind, key)
);

-- The people in the data (src/lib/contacts.ts): a login at a source, or a
-- sender named in a document. id says which, so the two never merge.
CREATE TABLE IF NOT EXISTS contacts (
  id      text PRIMARY KEY,
  kind    text NOT NULL,
  name    text,
  email   text,
  phone   text,
  company text,
  source  text NOT NULL,
  raw     jsonb NOT NULL DEFAULT '{}'::jsonb,
  seen_at timestamptz NOT NULL
);

-- How far the copy of the tickets lags its source (src/lib/tickets.ts). lag:
-- a ticket arrived by pull or webhook, lag_ms after its last change. missed:
-- reconciliation found a change the pulls didn't. gone: it dropped a ticket the
-- source no longer holds (lag_ms null).
CREATE TABLE IF NOT EXISTS ticket_events (
  id        bigserial PRIMARY KEY,
  source    text NOT NULL,
  ticket_id text NOT NULL,
  path      text NOT NULL CHECK (path IN ('pull', 'webhook', 'reconcile')),
  kind      text NOT NULL CHECK (kind IN ('lag', 'missed', 'gone')),
  lag_ms    integer,
  at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ticket_events_by_time ON ticket_events (at DESC);

-- The people and services that sign in (src/lib/auth.ts), each with one role:
-- a viewer reads, an agent also acts, an admin also administers.
CREATE TABLE IF NOT EXISTS users (
  id         text PRIMARY KEY,
  name       text NOT NULL,
  kind       text NOT NULL CHECK (kind IN ('person', 'service')),
  role       text NOT NULL CHECK (role IN ('viewer', 'agent', 'admin')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- A user's keys: never the key, only its hash, and its last 4 characters to
-- tell keys apart. A user may hold 2 at once, to replace one without a gap.
CREATE TABLE IF NOT EXISTS keys (
  id           text PRIMARY KEY,
  user_id      text NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  hash         text NOT NULL UNIQUE,
  last4        text NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz,
  revoked_at   timestamptz
);

-- A signed-in browser: the hash of its cookie, the key it signed in with
-- (revoking the key ends the session) and when it ends.
CREATE TABLE IF NOT EXISTS sessions (
  hash       text PRIMARY KEY,
  key_id     text NOT NULL REFERENCES keys (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

-- A user's own token for another system (src/lib/credentials.ts), sealed by
-- src/lib/secrets.ts; fingerprint names the key that sealed it.
CREATE TABLE IF NOT EXISTS credentials (
  user_id     text NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  provider    text NOT NULL,
  sealed      text NOT NULL,
  fingerprint text NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, provider)
);

${TABLES.join("\n\n")}

-- Tenancy. Keep it last, so it covers every table above, and any added later.
-- The app queries as workbot_app (src/lib/db.ts), which owns nothing: the
-- policy limits it to the rows of app.tenant, whatever a query forgets.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'workbot_app') THEN
    CREATE ROLE workbot_app NOLOGIN NOBYPASSRLS;
  END IF;
EXCEPTION
  -- Another database of the same server made it at the same moment.
  WHEN duplicate_object OR unique_violation THEN NULL;
END $$;

GRANT workbot_app TO CURRENT_USER;

-- An empty app.tenant counts as none: it is what a pooled connection holds
-- after a transaction's own setting ends. A row that was there before gets the
-- tenant the schema is applied with; with none, it stays nobody's (no policy
-- shows it) until a run that has one.
--
-- Every cold start runs this, so it changes only what is missing: ALTER TABLE
-- and CREATE POLICY lock the table against reads until the schema commits. To
-- change the policy, give it a new name.
--
-- LangGraph's checkpoint tables are left out: its PostgresSaver connects by
-- itself, with no app.tenant (src/lib/frameworks/langgraph.ts).
--
-- Code from before tenancy sets no app.tenant, so its inserts fail NOT NULL.
-- To roll back to it, run ALTER TABLE <table> ALTER COLUMN tenant DROP NOT NULL
-- and ALTER TABLE <table> NO FORCE ROW LEVEL SECURITY on each table.
DO $$
DECLARE
  item record;
  own  constant text := $sql$nullif(current_setting('app.tenant', true), '')$sql$;
BEGIN
  FOR item IN
    SELECT oid, oid::regclass AS name FROM pg_class
    WHERE relnamespace = current_schema()::regnamespace AND relkind IN ('r', 'p')
      AND relname NOT IN ('checkpoints', 'checkpoint_blobs',
                          'checkpoint_writes', 'checkpoint_migrations')
    ORDER BY relname
  LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_attribute
                   WHERE attrelid = item.oid AND attname = 'tenant'
                     AND NOT attisdropped) THEN
      EXECUTE format('ALTER TABLE %s ADD COLUMN tenant text DEFAULT %s',
                     item.name, own);
    END IF;
    IF NOT (SELECT attnotnull FROM pg_attribute
            WHERE attrelid = item.oid AND attname = 'tenant') THEN
      -- Forced, the owner would not see the rows that have no tenant.
      EXECUTE format('ALTER TABLE %s NO FORCE ROW LEVEL SECURITY', item.name);
      EXECUTE format('UPDATE %s SET tenant = %s WHERE tenant IS NULL',
                     item.name, own);
      BEGIN
        EXECUTE format('ALTER TABLE %s ALTER COLUMN tenant SET NOT NULL',
                       item.name);
      EXCEPTION WHEN not_null_violation THEN NULL;
      END;
    END IF;
    IF NOT (SELECT relrowsecurity AND relforcerowsecurity FROM pg_class
            WHERE oid = item.oid) THEN
      EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', item.name);
      EXECUTE format('ALTER TABLE %s FORCE ROW LEVEL SECURITY', item.name);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policy
                   WHERE polrelid = item.oid AND polname = 'tenant_only') THEN
      BEGIN
        -- (SELECT ...): the setting is read once a statement, not once a row.
        EXECUTE format(
          'CREATE POLICY tenant_only ON %s USING (tenant = (SELECT %s)) '
          'WITH CHECK (tenant = (SELECT %s))',
          item.name, own, own);
      EXCEPTION WHEN duplicate_object THEN NULL; -- Another run made it.
      END;
    END IF;
  END LOOP;

  FOR item IN
    SELECT oid::regclass AS name FROM pg_class
    WHERE relnamespace = current_schema()::regnamespace
      AND relkind IN ('r', 'p', 'v', 'm', 'f')
      AND NOT (has_table_privilege('workbot_app', oid, 'SELECT')
               AND has_table_privilege('workbot_app', oid, 'INSERT')
               AND has_table_privilege('workbot_app', oid, 'UPDATE')
               AND has_table_privilege('workbot_app', oid, 'DELETE'))
  LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %s TO workbot_app',
                   item.name);
  END LOOP;

  FOR item IN
    SELECT oid::regclass AS name FROM pg_class
    WHERE relnamespace = current_schema()::regnamespace
      -- CASE: has_sequence_privilege fails on what is not a sequence.
      AND CASE WHEN relkind = 'S'
          THEN NOT has_sequence_privilege('workbot_app', oid, 'USAGE') END
  LOOP
    EXECUTE format('GRANT USAGE ON SEQUENCE %s TO workbot_app', item.name);
  END LOOP;
END $$;
`;
