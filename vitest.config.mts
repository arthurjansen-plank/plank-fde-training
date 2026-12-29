import { fileURLToPath } from "node:url";

import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Every test file gets its own empty in-memory Postgres (PGlite).
    env: { DATABASE_URL: "memory://" },
    // *.live.test.ts calls real APIs and costs money: only
    // npm run test:live (vitest.live.config.ts) runs it.
    exclude: [...configDefaults.exclude, "**/*.live.test.ts"],
    // CI's runners start a database per file on fewer cores, and a few tests
    // went past the default 5 s there while taking well under 1 s here. More
    // time on CI only, so a test that hangs still fails.
    testTimeout: process.env.CI ? 20_000 : 5_000,
    hookTimeout: process.env.CI ? 20_000 : 10_000,
  },
  resolve: {
    // Same alias as tsconfig.json: "@/lib/config" means "src/lib/config".
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
});
