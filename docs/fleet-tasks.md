# Fleet tasks

The open batch: small tasks for the agent fleet, written with `/brief` or `/linear-fleet` (one Linear ticket split into
tasks). `node scripts/fleet.mjs file docs/fleet-tasks.md` files each one as a GitHub issue labeled `fleet`. Numbers go
on from the batches in `docs/fleet/`, so a new task never shares a title with a filed one; a finished batch moves there.

## F92: Rename the traces' tenant column to caller

### Goal

`traces.tenant` and the trace context's `tenant` name whom a model call served (a visitor, `terminal`, `eval`), not the
customer. Renaming them to `caller` frees the word "tenant" for the customer a deployment serves, which the next task
adds to every table. Part of WB-179: Rename the traces' and cache's tenant column to caller.

### Acceptance criteria

- [ ] `src/lib/schema.ts` creates `traces` with `caller text NOT NULL`, and after it a guarded migration (a `DO` block)
      renames an old `tenant` column to `caller` only when `tenant` exists and `caller` does not, so the schema applies
      twice, and to a database made before this change, without an error.
- [ ] In `src/lib/tracing.ts`: `TraceContext.caller`, `currentCaller()`, `callerName()`, and `traceSummary` returns
      `callers` with a `caller` field; `spend(ctx)` takes `ctx.caller`. No `tenant` is left in the file.
- [ ] `src/lib/cache.ts` keeps one cache per caller, through `currentCaller()`.
- [ ] Every `withTrace({ tenant, … })` in the app, the CLIs and the tests passes `caller`; `/admin/traces` says "Spend
      by caller".
- [ ] `README.md`, `AGENTS.md` and `src/AGENTS.md` say caller where they meant the traces' tenant.
- [ ] `npm run check` passes.

### Constraints

A rename only: no behavior changes, and no new column. Leave `src/lib/__tests__/tenant.test.ts` (it is about customers,
the new meaning) and `brain/architecture/decisions.md` (a record of what was decided) as they are. Change only the files
below; `git grep -n tenant` afterwards should show only those 2 files, the schema's migration and the docs about
customers. `promptOf(name, tenant)` in `src/lib/prompts.ts` becomes `promptOf(name, caller)`;
`src/test/consistency.test.tsx` may check the `withTrace` call shape.

### Related code and docs

- changes: `src/lib/schema.ts`
- changes: `src/lib/tracing.ts`
- changes: `src/lib/__tests__/tracing.test.ts`
- changes: `src/lib/cache.ts`
- changes: `src/lib/__tests__/cache.test.ts`
- changes: `src/lib/prompts.ts`
- changes: `src/lib/route-eval.ts`
- changes: `src/lib/__tests__/route-eval.test.ts`
- changes: `src/lib/session.ts`
- changes: `src/lib/__tests__/session.test.ts`
- changes: `src/app/admin/traces/traces.tsx`
- changes: `src/app/admin/traces/__tests__/traces.test.tsx`
- changes: `src/app/requests/new/actions.ts`
- changes: `src/app/requests/[id]/actions.ts`
- changes: `src/app/api/chat/route.ts`
- changes: `src/app/api/chat/__tests__/route.test.ts`
- changes: `src/app/api/intake/route.ts`
- changes: `src/app/api/intake/__tests__/route.test.ts`
- changes: `src/app/api/voice/route.ts`
- changes: `src/app/api/generate/route.ts`
- changes: `src/app/api/documents/route.ts`
- changes: `src/inngest/document-approval.ts`
- changes: `src/inngest/__tests__/document-approval.test.ts`
- changes: `src/inngest/__tests__/watch.test.ts`
- changes: `src/test/consistency.test.tsx`
- changes: `cli/eval.ts`
- changes: `cli/eval-calibrate.ts`
- changes: `cli/eval-generate.ts`
- changes: `cli/routes.ts`
- changes: `README.md`
- changes: `AGENTS.md`
- changes: `src/AGENTS.md`
- reads: `src/lib/db.ts`

### Test

Write first, in `src/lib/__tests__/tracing.test.ts`: "renames an old tenant column to caller, and applies twice" creates
the old `traces` table (with `tenant`) on a fresh PGlite, inserts a row, applies `SCHEMA` twice, and expects the row's
value under `caller` and no `tenant` column. It fails today because `SCHEMA` has no migration and `traces` has `tenant`.

## F93: Store users, keys and sessions and check them in auth.ts

### Goal

WorkBot has no sign-in: anyone who reaches it uses it. `src/lib/auth.ts` gives people and services a role and a key,
turns a key into a session, and lets a route check the caller's role, answering 401 with no caller and 403 when the role
is too low. Part of WB-183: Store users, keys and sessions and check them in auth.ts.

### Acceptance criteria

- [ ] `src/lib/auth.ts` exports `Role` (`"viewer" | "agent" | "admin"`, each with everything the one before has),
      `permits(role, needed)`, and `createUser({ name, kind: "person" | "service", role })`, which writes `users`.
- [ ] `issueKey(userId)` returns `{ id, key, last4 }` once: the key is `wb_` and 32 random bytes in base64url, and only
      its SHA-256 hash and last 4 characters are stored in `keys`. A user may hold 2 unrevoked keys; a third throws
      "Revoke a key first". `revokeKey(id)` sets `revoked_at`.
- [ ] `startSession(key)` returns `{ token, expiresAt }` for an unrevoked key (7 days from now; the token's hash goes in
      `sessions`, and the key's `last_used_at` is set), or `null`.
- [ ] `userOf(request)` returns the user `{ id, name, kind, role }` for the `workbot_session` cookie of a live session
      whose key is unrevoked, or for `Authorization: Bearer <key>` with an unrevoked key; otherwise `null`. An expired
      session or a revoked key is `null`.
- [ ] `authorized(request, needed)` returns `{ ok: true, user }`, or `{ ok: false, response }` with a 401 JSON response
      when there is no caller and a 403 when the role is below `needed`.
- [ ] Rows are parsed with Zod; SQL values go as `$1, $2`. `npm run check` passes.

### Constraints

The tables already exist (`users`, `keys`, `sessions` in `src/lib/schema.ts`): don't change them. No page, proxy or
route uses `auth.ts` yet; later tasks do. Use `node:crypto` only, no new package. Change only the files below.

### Related code and docs

- changes: `src/lib/auth.ts`
- changes: `src/lib/__tests__/auth.test.ts`
- reads: `src/lib/schema.ts`
- reads: `src/lib/db.ts`
- reads: `src/lib/tickets.ts`

### Test

Write first, in `src/lib/__tests__/auth.test.ts`: "a second key works beside the first, and a third is refused", "stores
only the hash" (no row holds the key), "revoking the key ends its session", "an expired session is no one" (insert an
`expires_at` in the past), and "authorized answers 401 with no caller and 403 for a viewer where an agent is needed". They
fail today because `src/lib/auth.ts` doesn't exist.

## F94: Seal secrets with AES-256-GCM and store credentials

### Goal

A person's own token for another system must never sit in the database in the clear. `src/lib/secrets.ts` seals and
opens text under `SECRETS_KEY`, and `src/lib/credentials.ts` stores each user's tokens sealed, opens one only for the
call that needs it, and moves them all to a new key. Part of WB-191: Seal secrets with AES-256-GCM and store credentials.

### Acceptance criteria

- [ ] `src/lib/secrets.ts` exports `fingerprint(key)` (the first 16 hex characters of the key's SHA-256),
      `seal(text, keys?)` returning `{ sealed, fingerprint }` (`sealed`: base64 of a random 12-byte IV, the 16-byte tag
      and the ciphertext, AES-256-GCM) and `open(sealed, fingerprint, keys?)`. `keys` is
      `{ key, previous }`, `config.secrets` by default.
- [ ] `seal` throws "SECRETS_KEY is not set" without a key. `open` uses the key whose fingerprint matches (the current
      one or the previous one), and throws when neither does or when the sealed text was changed.
- [ ] `src/lib/credentials.ts` exports `saveCredential(userId, provider, token)` (an upsert into `credentials`),
      `withCredential(userId, provider, fn)` (opens the token, returns `fn(token)`, or `null` when there is none),
      `revokeCredential(userId, provider)` (deletes the row) and `reseal(keys?)`, which reseals under the current key
      every row whose fingerprint is not the current key's and returns `{ moved, kept }`; a second run moves 0.
- [ ] Rows are parsed with Zod; SQL values go as `$1, $2`. `npm run check` passes.

### Constraints

The table already exists (`credentials` in `src/lib/schema.ts`) and so does `config.secrets` (32-byte Buffers, or
undefined): don't change them. Tests pass their own keys (`Buffer.alloc(32, 1)`), never a real one, and insert a row in
`users` first for the foreign key. Use `node:crypto` only, no new package. No caller uses `credentials.ts` yet. Change
only the files below.

### Related code and docs

- changes: `src/lib/secrets.ts`
- changes: `src/lib/__tests__/secrets.test.ts`
- changes: `src/lib/credentials.ts`
- changes: `src/lib/__tests__/credentials.test.ts`
- reads: `src/lib/config.ts`
- reads: `src/lib/schema.ts`
- reads: `src/lib/db.ts`

### Test

Write first, in `src/lib/__tests__/secrets.test.ts`: "opens what it sealed", "refuses a changed byte", "opens with the
previous key by its fingerprint" and "refuses an unknown fingerprint". In `src/lib/__tests__/credentials.test.ts`: "the
stored row is not the token" (the `sealed` column doesn't contain it), "withCredential opens it for the call" and "reseal
moves every token to the new key, and a second run moves none". They fail today because neither module exists.
