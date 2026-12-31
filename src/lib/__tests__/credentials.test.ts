import { beforeEach, describe, expect, it, vi } from "vitest";

import { config } from "@/lib/config";
import {
  reseal,
  revokeCredential,
  saveCredential,
  withCredential,
} from "@/lib/credentials";
import { query } from "@/lib/db";

const first = Buffer.alloc(32, 1);
const second = Buffer.alloc(32, 2);

const stored = () =>
  query("SELECT * FROM credentials ORDER BY user_id, provider");
const read = (userId: string, provider = "github") =>
  withCredential(userId, provider, async (token) => token);

beforeEach(async () => {
  config.secrets = { key: first, previous: undefined };
  // Deletes their credentials too (ON DELETE CASCADE).
  await query("DELETE FROM users");
  await query(
    "INSERT INTO users (id, name, kind, role) VALUES ('ana', 'Ana', 'person', 'agent'), ('bo', 'Bo', 'person', 'agent')",
  );
});

describe("credentials", () => {
  it("the stored row is not the token", async () => {
    await saveCredential("ana", "github", "ghp_token");
    const [row] = await stored();
    expect(row.sealed).not.toContain("ghp_token");
    expect(
      Buffer.from(String(row.sealed), "base64").toString("latin1"),
    ).not.toContain("ghp_token");
  });

  it("withCredential opens it for the call", async () => {
    await saveCredential("ana", "github", "ghp_token");
    const fn = vi.fn(async (token: string) => token.length);
    expect(await withCredential("ana", "github", fn)).toBe(9);
    expect(fn).toHaveBeenCalledWith("ghp_token");
  });

  it("gives null without a token, and does not call", async () => {
    const fn = vi.fn(async (token: string) => token);
    expect(await withCredential("ana", "github", fn)).toBeNull();
    expect(fn).not.toHaveBeenCalled();
  });

  it("saving again replaces the token", async () => {
    await saveCredential("ana", "github", "old");
    await saveCredential("ana", "github", "new");
    expect(await stored()).toHaveLength(1);
    expect(await read("ana")).toBe("new");
  });

  it("revoke deletes only that row", async () => {
    await saveCredential("ana", "github", "a");
    await saveCredential("ana", "linear", "b");
    await saveCredential("bo", "github", "c");
    await revokeCredential("ana", "github");
    expect(await read("ana")).toBeNull();
    expect(await read("ana", "linear")).toBe("b");
    expect(await read("bo")).toBe("c");
  });

  it("reseal moves every token to the new key, and a second run moves none", async () => {
    await saveCredential("ana", "github", "a");
    await saveCredential("bo", "github", "b");
    config.secrets = { key: second, previous: first };
    await saveCredential("ana", "linear", "c");

    expect(await reseal()).toEqual({ moved: 2, kept: 1 });
    expect(await reseal()).toEqual({ moved: 0, kept: 3 });

    // The previous key is no longer needed.
    config.secrets = { key: second, previous: undefined };
    expect(await read("ana")).toBe("a");
    expect(await read("bo")).toBe("b");
    expect(await read("ana", "linear")).toBe("c");
  });

  it("reseal takes its own keys", async () => {
    await saveCredential("ana", "github", "a");
    const keys = { key: second, previous: first };
    expect(await reseal(keys)).toEqual({ moved: 1, kept: 0 });
    config.secrets = keys;
    expect(await read("ana")).toBe("a");
  });

  it("reseal fails on a token no key opens", async () => {
    await saveCredential("ana", "github", "a");
    await expect(reseal({ key: second, previous: undefined })).rejects.toThrow(
      "No key",
    );
  });
});
