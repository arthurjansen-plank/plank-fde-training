import { beforeEach, describe, expect, it, vi } from "vitest";

import { createUser, issueKey } from "@/lib/auth";
import { query } from "@/lib/db";

import { signIn, signOut } from "../actions";

// cookies(), headers() and redirect() only work inside a real Server Function.
const request = vi.hoisted(() => ({
  proto: "https",
  jar: new Map<string, string>(),
  options: undefined as object | undefined,
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-proto": request.proto }),
  cookies: async () => ({
    get: (name: string) => {
      const value = request.jar.get(name);
      return value ? { name, value } : undefined;
    },
    set: (name: string, value: string, options: object) => {
      request.jar.set(name, value);
      request.options = options;
    },
    delete: (name: string) => request.jar.delete(name),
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

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
};

async function newKey() {
  const user = await createUser({ name: "Ana", kind: "person", role: "admin" });
  return (await issueKey(user.id)).key;
}

beforeEach(async () => {
  await query("DELETE FROM users");
  request.proto = "https";
  request.jar.clear();
  request.options = undefined;
});

describe("signIn", () => {
  it("sets a 7 day session cookie and goes to next", async () => {
    const key = await newKey();

    await expect(
      signIn(form({ key: ` ${key} `, next: "/admin/tickets" })),
    ).rejects.toThrow(/^redirect \/admin\/tickets$/);

    expect(request.jar.get("workbot_session")).toBeTruthy();
    expect(request.options).toEqual({
      httpOnly: true,
      sameSite: "lax",
      secure: true,
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });
  });

  it("is not secure on plain http", async () => {
    request.proto = "http";

    await expect(signIn(form({ key: await newKey() }))).rejects.toThrow(
      /^redirect \/$/,
    );

    expect(request.options).toMatchObject({ secure: false });
  });

  it("never redirects off this site", async () => {
    const key = await newKey();

    for (const next of [
      "//evil.example",
      "https://evil.example",
      "/\\evil.example",
    ]) {
      await expect(signIn(form({ key, next })), next).rejects.toThrow(
        /^redirect \/$/,
      );
    }
  });

  it("sends a bad key back to sign in, with no cookie", async () => {
    await expect(
      signIn(form({ key: "wb_nope", next: "/admin" })),
    ).rejects.toThrow(/^redirect \/sign-in\?error=key&next=%2Fadmin$/);
    await expect(signIn(form({}))).rejects.toThrow(/error=key/);

    expect(request.jar.size).toBe(0);
  });
});

describe("signOut", () => {
  it("ends the session and drops the cookie", async () => {
    await expect(signIn(form({ key: await newKey() }))).rejects.toThrow();

    await expect(signOut()).rejects.toThrow(/^redirect \/$/);

    expect(request.jar.size).toBe(0);
    expect(await query("SELECT hash FROM sessions")).toHaveLength(0);
  });
});
