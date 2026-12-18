import { readdirSync, readFileSync } from "node:fs";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { appRoutes, routeFor } from "@/test/app-routes";

import nextConfig from "../../next.config";

// The app, its links and its docs drift apart one small edit at a time: a
// route moves and a footer link, a README row or a comment still points at
// the old address. These tests compare them, so the drift fails CI.

vi.mock("next/navigation", () => ({ usePathname: () => "/admin" }));

const read = (file: string) => readFileSync(file, "utf8");

async function redirects() {
  return (await nextConfig.redirects?.()) ?? [];
}

// In-app paths in rendered markup.
function internalHrefs(markup: string): string[] {
  return [...markup.matchAll(/href="([^"]*)"/g)]
    .map((m) => m[1].replaceAll("&amp;", "&"))
    .filter((href) => href.startsWith("/") && !href.startsWith("//"));
}

describe("the README routes table", () => {
  const documented = read("README.md")
    .split("\n")
    .filter((line) => /^\| `\/[^`]*` +\| (Page|API|File) /.test(line))
    .map((line) => line.match(/`([^`]*)`/)![1]);

  it("lists every route the app serves", () => {
    for (const route of appRoutes()) {
      expect(
        documented.some((doc) => routeFor(doc, [route]) === route),
        `${route} is missing from README.md's Routes table`,
      ).toBe(true);
    }
  });

  it("lists no route the app doesn't serve", () => {
    for (const doc of documented) {
      expect(routeFor(doc), `README.md documents ${doc}`).toBeDefined();
    }
  });
});

describe("environment variables", () => {
  const inCode = new Set(
    [
      ...read("src/lib/env.ts")
        // Comments show example names; only code counts.
        .replace(/\/\/.*$/gm, "")
        .matchAll(/process\.env\.([A-Z0-9_]+)/g),
    ]
      .map((m) => m[1])
      // Set by Node and Next.js themselves, never by a person.
      .filter((name) => name !== "NODE_ENV"),
  );
  const inExample = new Set(
    [...read(".env.example").matchAll(/^([A-Z0-9_]+)=/gm)].map((m) => m[1]),
  );

  it("every variable env.ts reads is in .env.example, and the other way round", () => {
    expect([...inExample].sort()).toEqual([...inCode].sort());
  });

  it(".env.example holds no real secret, only empty or example values", () => {
    for (const [, name, value] of read(".env.example").matchAll(
      /^([A-Z0-9_]+)=(.*)$/gm,
    )) {
      expect(value.length, `${name} has a value`).toBeLessThan(20);
    }
  });
});

describe("links in the shared layout", () => {
  it("the header, footer, admin nav and landing page link only to real routes", async () => {
    const { SiteHeader } = await import("@/components/site-header");
    const { SiteFooter } = await import("@/components/site-footer");
    const { AdminNav } = await import("@/app/admin/admin-nav");
    const { default: Home } = await import("@/app/page");
    const sources = { SiteHeader, SiteFooter, AdminNav, Home };
    const sourceRedirects = new Set((await redirects()).map((r) => r.source));

    for (const [name, Component] of Object.entries(sources)) {
      for (const href of internalHrefs(renderToStaticMarkup(<Component />))) {
        expect(routeFor(href), `${name} links to ${href}`).toBeDefined();
        // Linking through a redirect costs every visitor a round trip.
        expect(sourceRedirects.has(href), `${name} → ${href}`).toBe(false);
      }
    }
  });
});

describe("redirects in next.config.ts", () => {
  it("each lands on a real route, in one hop, and hides no page", async () => {
    const all = await redirects();
    const sources = new Set(all.map((r) => r.source));
    for (const { source, destination } of all) {
      expect(routeFor(destination), `${source} → ${destination}`).toBeDefined();
      expect(sources.has(destination), `chain at ${destination}`).toBe(false);
      // A redirect runs before pages, so a page at the source is unreachable.
      expect(routeFor(source), `${source} is also a page`).toBeUndefined();
    }
  });
});

describe("paths named in docs and config comments", () => {
  // Skills are typed as /name, so they look like paths but are not.
  const skills = new Set(
    readdirSync(".claude/skills").map((name) => `/${name}`),
  );
  const files = [
    ".env.example",
    "src/app/api/AGENTS.md",
    "content/knowledge/AGENTS.md",
  ];

  it("point at routes that exist, not at old addresses kept by a redirect", () => {
    for (const file of files) {
      // A /path not glued to a word, a dot or @ (so not src/x or @/lib/x).
      for (const [, path] of read(file).matchAll(
        /(?<![\w.\]~/:@\-])(\/[a-z][\w\-]*(?:\/[\w\-<>[\].]+)*)/g,
      )) {
        if (skills.has(path)) continue;
        expect(routeFor(path), `${file} names ${path}`).toBeDefined();
      }
    }
  });
});

describe("model calls in the app", () => {
  // A call outside withTrace isn't recorded, so a route that forgot it would
  // spend money no dashboard shows.
  it("every file that picks a model says whom it is for, with withTrace", () => {
    const files = ["src/app", "src/inngest"].flatMap((folder) =>
      readdirSync(folder, { recursive: true, encoding: "utf8" })
        .filter((file) => /\.tsx?$/.test(file) && !file.includes("__tests__"))
        .map((file) => `${folder}/${file}`),
    );
    const callers = files.filter((file) =>
      /\b(chatModel|streamChat|streamPage)\(/.test(read(file)),
    );
    expect(callers).toHaveLength(8);
    for (const file of callers) {
      expect(read(file), file).toContain("withTrace(");
    }
  });
});
