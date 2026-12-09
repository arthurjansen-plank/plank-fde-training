import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// A config folder like the one `ant auth login` writes, with a token that
// has not expired, so the SDK sends it without trying to renew it.
export function signedIn(): string {
  const dir = mkdtempSync(join(tmpdir(), "ant-login-"));
  mkdirSync(join(dir, "configs"));
  mkdirSync(join(dir, "credentials"));
  writeFileSync(
    join(dir, "configs", "default.json"),
    JSON.stringify({ authentication: { type: "user_oauth" } }),
  );
  const credentials = join(dir, "credentials", "default.json");
  writeFileSync(
    credentials,
    JSON.stringify({
      type: "oauth_token",
      access_token: "token-from-the-browser",
      expires_at: 4_102_444_800, // 2100
    }),
  );
  chmodSync(credentials, 0o600); // the SDK refuses a token others can read
  return dir;
}
