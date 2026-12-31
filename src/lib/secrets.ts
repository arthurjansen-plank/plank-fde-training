import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";

import { config } from "@/lib/config";

// Seals text for storage with AES-256-GCM. A sealed value is base64 of a
// random IV, the authentication tag and the ciphertext, kept beside the
// fingerprint of the key that sealed it, so a key can be replaced.

export type SecretKeys = typeof config.secrets;

const IV_BYTES = 12;
const TAG_BYTES = 16;

// Names a key without giving it away.
export function fingerprint(key: Buffer): string {
  return createHash("sha256").update(key).digest("hex").slice(0, 16);
}

export function seal(text: string, keys: SecretKeys = config.secrets) {
  if (!keys.key) throw new Error("SECRETS_KEY is not set");
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", keys.key, iv);
  const data = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return {
    sealed: Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64"),
    fingerprint: fingerprint(keys.key),
  };
}

// Throws when no key has this fingerprint, or the sealed text was changed.
export function open(
  sealed: string,
  sealedBy: string,
  keys: SecretKeys = config.secrets,
): string {
  const key = [keys.key, keys.previous].find(
    (candidate) => candidate && fingerprint(candidate) === sealedBy,
  );
  if (!key) throw new Error(`No key with fingerprint ${sealedBy}`);
  const bytes = Buffer.from(sealed, "base64");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key,
    bytes.subarray(0, IV_BYTES),
    // Refuses a shortened tag, which would be easier to forge.
    { authTagLength: TAG_BYTES },
  );
  decipher.setAuthTag(bytes.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
  return Buffer.concat([
    decipher.update(bytes.subarray(IV_BYTES + TAG_BYTES)),
    decipher.final(),
  ]).toString("utf8");
}
