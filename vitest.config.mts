import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Every test file gets its own empty in-memory Postgres (PGlite).
    env: { DATABASE_URL: "memory://" },
  },
  resolve: {
    // Same alias as tsconfig.json: "@/lib/config" means "src/lib/config".
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
});
