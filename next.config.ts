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
  experimental: {
    // A recording is attached through a Server Action on the request page
    // (src/app/requests/[id]/actions.ts), so its body can be a 50 MB video.
    // proxy.ts runs on that page too, and the proxy keeps only its first
    // 10 MB of a body by default, so it gets the same limit.
    serverActions: { bodySizeLimit: "50mb" },
    proxyClientMaxBodySize: "50mb",
    // requireUser's forbidden() (src/lib/auth.ts) renders src/app/forbidden.tsx.
    authInterrupts: true,
  },
  // src/lib/knowledge.ts reads these files at run time for slugs that were
  // not prerendered, so the server bundle must ship them.
  outputFileTracingIncludes: {
    // src/lib/rules.ts reads these when it loads, and the tools, tickets and
    // workflows of many routes import it, so every server route gets them.
    "/*": ["./content/rules.rules", "./content/customers/*"],
    "/policies/*": ["./content/knowledge/policies/**/*.md"],
    // The scoreboard page reads these files on each request.
    "/admin/evals": [
      "./docs/frameworks.md",
      "./content/eval/scoreboard.jsonl",
      "./content/eval/fleet.json",
    ],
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
