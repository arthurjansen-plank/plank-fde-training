import { fileURLToPath } from "node:url";

import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Every test file gets its own empty in-memory Postgres (PGlite).
    env: { DATABASE_URL: "memory://" },
    // *.live.test.ts calls real APIs and costs money: only
    // npm run test:live (vitest.live.config.ts) runs it.
    exclude: [...configDefaults.exclude, "**/*.live.test.ts"],
  },
  resolve: {
    // Same alias as tsconfig.json: "@/lib/config" means "src/lib/config".
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
});
