import { readdirSync } from "node:fs";
import path from "node:path";

// The routes the app really serves, read from the files in src/app, so
// tests can check that every link and every documented path exists.

const APP_DIR = path.resolve("src", "app");

// Files that make a folder a route, and metadata files served as-is.
const ROUTE_FILES = new Set(["page.tsx", "route.ts"]);
const METADATA_FILES = new Set(["robots.txt", "icon.svg"]);

// Every route as a pattern, such as "/requests/[id]" or "/robots.txt".
export function appRoutes(): string[] {
  const routes: string[] = [];
  const walk = (dir: string, segments: string[]) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        // A (group) folder organizes files without adding to the URL.
        const grouped = /^\(.*\)$/.test(entry.name);
        walk(
          path.join(dir, entry.name),
          grouped ? segments : [...segments, entry.name],
        );
      } else if (ROUTE_FILES.has(entry.name)) {
        routes.push(`/${segments.join("/")}`);
      } else if (METADATA_FILES.has(entry.name) && segments.length === 0) {
        routes.push(`/${entry.name}`);
      }
    }
  };
  walk(APP_DIR, []);
  return routes.sort();
}

// [id] in a route takes any value; <name> in a doc stands for any segment.
const isRouteParam = (segment: string) => /^\[.+\]$/.test(segment);
const isDocPlaceholder = (segment: string) => /^<.+>$/.test(segment);

// The route that serves a path (with an optional ?query or #hash), if any.
// A doc path such as /api/<name> matches any route of that shape.
export function routeFor(
  pathname: string,
  routes = appRoutes(),
): string | undefined {
  const clean = pathname.split(/[?#]/)[0].replace(/\/$/, "") || "/";
  const parts = clean.split("/").filter(Boolean);
  return routes.find((route) => {
    const segments = route.split("/").filter(Boolean);
    return (
      segments.length === parts.length &&
      segments.every(
        (segment, i) =>
          isRouteParam(segment) ||
          isDocPlaceholder(parts[i]) ||
          segment === parts[i],
      )
    );
  });
}
