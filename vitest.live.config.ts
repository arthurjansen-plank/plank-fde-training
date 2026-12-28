import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

import { defineConfig } from "vitest/config";

// The live suite: src/**/*.live.test.ts against the real APIs, on the
// smallest models. npm run test:live runs it; npm test and CI never do.
//
// It takes only the model keys (and ANTHROPIC_AUTH) and the ticketing system's token and
// repository from .env.local, so no other secret (the database, PostHog) reaches a test, and
// no analytics event is sent.

const KEYS = [
  "ANTHROPIC_API_KEY",
  "ANTHROPIC_AUTH",
  "OPENAI_API_KEY",
  "GITHUB_TOKEN",
  "GITHUB_REPO",
] as const;

const file = existsSync(".env.local")
  ? parseEnv(readFileSync(".env.local", "utf8"))
  : {};
const keys = Object.fromEntries(
  KEYS.flatMap((name) => {
    const value = process.env[name] ?? file[name];
    return value ? [[name, value]] : [];
  }),
);

export default defineConfig({
  test: {
    include: ["src/**/*.live.test.ts"],
    env: { DATABASE_URL: "memory://", ...keys },
    // A real reply takes a few seconds; the SDK may retry a 429 or 529.
    testTimeout: 60_000,
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
});
