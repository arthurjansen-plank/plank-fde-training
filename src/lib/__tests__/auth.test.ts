import { createHash } from "node:crypto";

import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  authorized,
  createUser,
  currentUser,
  endSession,
  issueKey,
  permits,
  requireUser,
  revokeKey,
  safeNext,
  startSession,
  userOf,
} from "@/lib/auth";
import { query } from "@/lib/db";

// cookies(), redirect() and forbidden() only work inside a real request.
const jar = vi.hoisted(() => ({ token: undefined as string | undefined }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "workbot_session" && jar.token
        ? { name, value: jar.token }
        : undefined,
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect ${url}`);
  },
  forbidden: () => {
    throw new Error("forbidden");
  },
}));

const sha256 = (text: string) =>
  createHash("sha256").update(text).digest("hex");

const request = (headers: Record<string, string> = {}) =>
  new Request("http://localhost/api/anything", { headers });

const bearer = (key: string) => request({ authorization: `Bearer ${key}` });

const cookie = (token: string) =>
  request({ cookie: `visitor=abc; workbot_session=${token}` });

const ana = () =>
  createUser({ name: "Ana", kind: "person", role: "viewer" as const });

beforeEach(async () => {
  // Keys and sessions go with their user (ON DELETE CASCADE).
  await query("DELETE FROM users");
  jar.token = undefined;
});

const signedIn = async () => {
  const user = await ana();
  const { key } = await issueKey(user.id);
  jar.token = (await startSession(key))?.token;
  return { user, key };
};

describe("requireUser", () => {
  it("requireUser sends no one to sign in", async () => {
    await expect(requireUser("viewer")).rejects.toThrow("redirect /sign-in");
    jar.token = "made-up";
    await expect(requireUser("viewer")).rejects.toThrow("redirect /sign-in");
  });

  it("is forbidden for a viewer where an agent is needed", async () => {
    const { user } = await signedIn();

    await expect(requireUser("agent")).rejects.toThrow("forbidden");
    expect(await requireUser("viewer")).toEqual(user);
  });
});

describe("endSession", () => {
  it("ends that session only", async () => {
    const { user, key } = await signedIn();
    const first = jar.token ?? "";
    const second = (await startSession(key))?.token;

    await endSession(first);

    expect(await currentUser()).toBeNull();
    jar.token = second;
    expect(await currentUser()).toEqual(user);
  });
});

describe("safeNext", () => {
  it("keeps a path on this site", () => {
    expect(safeNext("/admin/tickets?page=2")).toBe("/admin/tickets?page=2");
  });

  it("refuses anything that could leave it", () => {
    for (const next of [
      "//evil.example",
      "https://evil.example",
      "/\\evil.example",
      "/\t/evil.example",
      "/.//evil.example",
      "admin",
      "",
      undefined,
    ]) {
      expect(safeNext(next), String(next)).toBe("/");
    }
  });
});

describe("permits", () => {
  it("gives each role what the one before has", () => {
    expect(permits("admin", "agent")).toBe(true);
    expect(permits("agent", "viewer")).toBe(true);
    expect(permits("agent", "agent")).toBe(true);
    expect(permits("viewer", "agent")).toBe(false);
    expect(permits("agent", "admin")).toBe(false);
  });
});

describe("keys", () => {
  it("a second key works beside the first, and a third is refused", async () => {
    const user = await ana();
    const first = await issueKey(user.id);
    const second = await issueKey(user.id);

    expect(await userOf(bearer(first.key))).toEqual(user);
    expect(await userOf(bearer(second.key))).toEqual(user);
    await expect(issueKey(user.id)).rejects.toThrow("Revoke a key first");
    expect(await query("SELECT id FROM keys")).toHaveLength(2);

    await revokeKey(first.id);
    const third = await issueKey(user.id);
    expect(await userOf(bearer(third.key))).toEqual(user);
  });

  it("never holds more than 2 when issued at once", async () => {
    const user = await ana();

    await Promise.allSettled([1, 2, 3, 4].map(() => issueKey(user.id)));

    const rows = await query("SELECT id FROM keys");
    expect(rows.length).toBeLessThanOrEqual(2);
  });

  it("stores only the hash", async () => {
    const user = await ana();
    const { key, last4 } = await issueKey(user.id);
    const session = await startSession(key);

    expect(key).toMatch(/^wb_[A-Za-z0-9_-]{43}$/);
    expect(last4).toBe(key.slice(-4));
    const [row] = await query("SELECT hash, last4 FROM keys");
    expect(row).toEqual({ hash: sha256(key), last4 });
    const stored = JSON.stringify([
      await query("SELECT * FROM keys"),
      await query("SELECT * FROM sessions"),
    ]);
    expect(stored).not.toContain(key);
    expect(stored).not.toContain(session?.token);
  });
});

describe("sessions", () => {
  it("starts a 7 day session and notes when the key was used", async () => {
    const user = await ana();
    const { key } = await issueKey(user.id);
    const before = Date.now();

    const session = await startSession(key);

    const week = 7 * 24 * 60 * 60 * 1000;
    const expires = session?.expiresAt.getTime() ?? 0;
    expect(expires).toBeGreaterThanOrEqual(before + week);
    expect(expires).toBeLessThanOrEqual(Date.now() + week);
    expect(await userOf(cookie(session?.token ?? ""))).toEqual(user);
    const [row] = await query("SELECT last_used_at FROM keys");
    expect(row?.last_used_at).not.toBeNull();
  });

  it("starts none for an unknown key", async () => {
    expect(await startSession("wb_nope")).toBeNull();
    expect(await query("SELECT hash FROM sessions")).toHaveLength(0);
  });

  it("revoking the key ends its session", async () => {
    const user = await ana();
    const { id, key } = await issueKey(user.id);
    const session = await startSession(key);

    await revokeKey(id);

    expect(await userOf(cookie(session?.token ?? ""))).toBeNull();
    expect(await userOf(bearer(key))).toBeNull();
    expect(await startSession(key)).toBeNull();
  });

  it("an expired session is no one", async () => {
    const user = await ana();
    const { id } = await issueKey(user.id);
    await query(
      "INSERT INTO sessions (hash, key_id, expires_at) VALUES ($1, $2, $3)",
      [sha256("old-token"), id, new Date(Date.now() - 1000).toISOString()],
    );

    expect(await userOf(cookie("old-token"))).toBeNull();
  });
});

describe("authorized", () => {
  it("authorized answers 401 with no caller and 403 for a viewer where an agent is needed", async () => {
    const user = await ana();
    const { key } = await issueKey(user.id);

    const nobody = await authorized(request(), "viewer");
    const viewer = await authorized(bearer(key), "agent");

    expect(nobody.ok).toBe(false);
    expect(!nobody.ok && nobody.response.status).toBe(401);
    expect(!nobody.ok && (await nobody.response.json())).toHaveProperty(
      "error",
    );
    expect(viewer.ok).toBe(false);
    expect(!viewer.ok && viewer.response.status).toBe(403);
    expect(await authorized(bearer(key), "viewer")).toEqual({ ok: true, user });
  });
});
