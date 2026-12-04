import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Same alias as tsconfig.json: "@/lib/config" means "src/lib/config".
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
});
