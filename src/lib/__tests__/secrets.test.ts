import { describe, expect, it } from "vitest";

import { fingerprint, open, seal } from "@/lib/secrets";

const first = Buffer.alloc(32, 1);
const second = Buffer.alloc(32, 2);
const keys = { key: first, previous: undefined };

describe("seal and open", () => {
  it("opens what it sealed", () => {
    const box = seal("ghp_token", keys);
    expect(box.fingerprint).toBe(fingerprint(first));
    expect(box.fingerprint).toMatch(/^[0-9a-f]{16}$/);
    expect(open(box.sealed, box.fingerprint, keys)).toBe("ghp_token");
  });

  it("uses a new IV each time", () => {
    expect(seal("ghp_token", keys).sealed).not.toBe(
      seal("ghp_token", keys).sealed,
    );
  });

  it("refuses a changed byte", () => {
    const box = seal("ghp_token", keys);
    const bytes = Buffer.from(box.sealed, "base64");
    // The IV, the tag and the ciphertext.
    for (const at of [0, 12, bytes.length - 1]) {
      const changed = Buffer.from(bytes);
      changed[at] ^= 1;
      expect(() =>
        open(changed.toString("base64"), box.fingerprint, keys),
      ).toThrow();
    }
  });

  it("opens with the previous key by its fingerprint", () => {
    const box = seal("ghp_token", keys);
    const rotated = { key: second, previous: first };
    expect(open(box.sealed, box.fingerprint, rotated)).toBe("ghp_token");
  });

  it("refuses an unknown fingerprint", () => {
    const box = seal("ghp_token", keys);
    expect(() =>
      open(box.sealed, box.fingerprint, { key: second, previous: undefined }),
    ).toThrow("No key");
  });

  it("does not seal without a key", () => {
    expect(() =>
      seal("ghp_token", { key: undefined, previous: first }),
    ).toThrow("SECRETS_KEY is not set");
  });
});
