import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // PGlite loads its WebAssembly and data files from its own folder at run
  // time, so it must stay a plain Node.js package instead of being bundled.
  serverExternalPackages: [
    "@electric-sql/pglite",
    "@electric-sql/pglite-pgvector",
  ],
  partialPrefetching: true,
  // src/lib/knowledge.ts reads these files at run time for slugs that were
  // not prerendered, so the server bundle must ship them.
  outputFileTracingIncludes: {
    "/policies/*": ["./content/knowledge/policies/**/*.md"],
  },
  // /settings used to redirect to /admin/settings; it is now the visitor's
  // own settings page (what WorkBot remembers), so no redirect is left.
  redirects() {
    return [];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
