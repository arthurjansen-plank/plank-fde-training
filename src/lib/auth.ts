import { createHash, randomBytes, randomUUID } from "node:crypto";

import { cookies } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import { z } from "zod";

import { query } from "@/lib/db";

// Who uses WorkBot: people and services, each with one role, their keys and
// the sessions a key starts. A key or a session token is a secret: only its
// SHA-256 hash is stored.

// Weakest first: each role has everything the one before has.
const Role = z.enum(["viewer", "agent", "admin"]);
export type Role = z.infer<typeof Role>;

const User = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum(["person", "service"]),
  role: Role,
});
export type User = z.infer<typeof User>;

const MAX_KEYS = 2;
const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const COOKIE = "workbot_session";

const sha256 = (text: string) =>
  createHash("sha256").update(text).digest("hex");

const secret = () => randomBytes(32).toString("base64url");

export function permits(role: Role, needed: Role): boolean {
  return Role.options.indexOf(role) >= Role.options.indexOf(needed);
}

export async function createUser({
  name,
  kind,
  role,
}: Omit<User, "id">): Promise<User> {
  const [row] = await query(
    "INSERT INTO users (id, name, kind, role) VALUES ($1, $2, $3, $4) RETURNING id, name, kind, role",
    [randomUUID(), name, kind, role],
  );
  return User.parse(row);
}

// The only time the key itself is seen.
export async function issueKey(userId: string) {
  const id = randomUUID();
  const key = `wb_${secret()}`;
  const last4 = key.slice(-4);
  await query(
    "INSERT INTO keys (id, user_id, hash, last4) VALUES ($1, $2, $3, $4)",
    [id, userId, sha256(key), last4],
  );
  // Counted after the insert, so keys issued at once can't pass the limit:
  // the last of them to count sees the others.
  const [row] = await query(
    "SELECT count(*) AS held FROM keys WHERE user_id = $1 AND revoked_at IS NULL",
    [userId],
  );
  if (z.object({ held: z.coerce.number() }).parse(row).held > MAX_KEYS) {
    await query("DELETE FROM keys WHERE id = $1", [id]);
    throw new Error("Revoke a key first");
  }
  return { id, key, last4 };
}

export async function revokeKey(id: string): Promise<void> {
  await query(
    "UPDATE keys SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL",
    [id],
  );
}

export async function startSession(key: string) {
  const token = secret();
  const expiresAt = new Date(Date.now() + SESSION_MS);
  // One statement: a key that is unknown or revoked starts nothing.
  const rows = await query(
    `WITH used AS (
       UPDATE keys SET last_used_at = now()
       WHERE hash = $1 AND revoked_at IS NULL RETURNING id
     )
     INSERT INTO sessions (hash, key_id, expires_at)
     SELECT $2, id, $3 FROM used RETURNING hash`,
    [sha256(key), sha256(token), expiresAt.toISOString()],
  );
  return rows.length > 0 ? { token, expiresAt } : null;
}

function cookieOf(request: Request, name: string): string | undefined {
  for (const part of request.headers.get("cookie")?.split(";") ?? []) {
    const [found, ...value] = part.trim().split("=");
    if (found === name) return value.join("=");
  }
}

const SELECT_USER = `SELECT users.id, users.name, users.kind, users.role
  FROM keys JOIN users ON users.id = keys.user_id`;

async function findUser(sql: string, secretText: string): Promise<User | null> {
  const [row] = await query(sql, [sha256(secretText)]);
  return row ? User.parse(row) : null;
}

const sessionUser = (token: string) =>
  findUser(
    `${SELECT_USER} JOIN sessions ON sessions.key_id = keys.id
     WHERE sessions.hash = $1 AND sessions.expires_at > now()
       AND keys.revoked_at IS NULL`,
    token,
  );

export async function endSession(token: string): Promise<void> {
  await query("DELETE FROM sessions WHERE hash = $1", [sha256(token)]);
}

// For pages and actions, which have no Request: who the session cookie says.
export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? sessionUser(token) : null;
}

export async function requireUser(needed: Role): Promise<User> {
  const user = await currentUser();
  if (!user) redirect("/sign-in");
  if (!permits(user.role, needed)) forbidden();
  return user;
}

// Where to go after signing in: a path on this site, or "/". Parsed as a
// browser would, so "//host", "/\host" and "/<tab>/host" don't pass.
export function safeNext(next: unknown): string {
  if (typeof next !== "string" || !next.startsWith("/")) return "/";
  const site = "http://site.invalid";
  const { origin, pathname, search, hash } = new URL(next, site);
  if (origin !== site || pathname.startsWith("//")) return "/";
  return `${pathname}${search}${hash}`;
}

export async function userOf(request: Request): Promise<User | null> {
  const token = cookieOf(request, COOKIE);
  if (token) {
    const user = await sessionUser(token);
    if (user) return user;
  }
  const header = request.headers.get("authorization") ?? "";
  const key = /^Bearer +(\S+)$/i.exec(header)?.[1];
  if (!key) return null;
  return findUser(
    `${SELECT_USER} WHERE keys.hash = $1 AND keys.revoked_at IS NULL`,
    key,
  );
}

export async function authorized(
  request: Request,
  needed: Role,
): Promise<{ ok: true; user: User } | { ok: false; response: Response }> {
  const user = await userOf(request);
  const refuse = (status: number, error: string) => ({
    ok: false as const,
    response: Response.json({ error }, { status }),
  });
  if (!user) return refuse(401, "Sign in first");
  if (!permits(user.role, needed)) {
    return refuse(403, `This needs the ${needed} role`);
  }
  return { ok: true, user };
}
