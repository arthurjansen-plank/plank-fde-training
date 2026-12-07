import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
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
