import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // PGlite loads its WebAssembly and data files from its own folder at run
  // time, so it must stay a plain Node.js package instead of being bundled.
  serverExternalPackages: ["@electric-sql/pglite"],
  partialPrefetching: true,
  // src/lib/policies.ts reads these files at run time for slugs that were not
  // prerendered, so the server bundle must ship them.
  outputFileTracingIncludes: {
    "/policies/*": ["./content/policies/**/*.md"],
  },
  // Settings moved into the admin console; old links keep working.
  redirects() {
    return [
      { source: "/settings", destination: "/admin/settings", permanent: true },
    ];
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
