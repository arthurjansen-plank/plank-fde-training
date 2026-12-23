import { readdirSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  getDocument,
  isDocumentFile,
  type KnowledgeDocument,
  listDocuments,
} from "@/lib/knowledge";
import { SECTIONS } from "@/lib/knowledge-model";
import { listPolicies } from "@/lib/policies";
import { TEAM_LABELS } from "@/lib/request-model";
import { appRoutes, routeFor } from "@/test/app-routes";

// The rules in content/knowledge/AGENTS.md, checked on every real document,
// so a new document that breaks one fails here instead of in a search.

async function allDocuments(): Promise<KnowledgeDocument[]> {
  const list = await listDocuments();
  return Promise.all(list.map(async ({ path }) => (await getDocument(path))!));
}

// Markdown links: [text](target).
const links = (body: string) =>
  [...body.matchAll(/\[[^\]]*\]\(([^)\s]+)\)/g)].map((m) => m[1]);

// A document's ## headings.
const headings = (body: string) =>
  [...body.matchAll(/^## (.+)$/gm)].map((m) => m[1].trim());

describe("the knowledge base in content/knowledge/", () => {
  it("holds 52 documents in 5 sections, the 9 policies among them", async () => {
    const docs = await listDocuments();
    expect(docs).toHaveLength(52);
    expect([...new Set(docs.map((d) => d.section))]).toEqual([...SECTIONS]);
    for (const section of SECTIONS) {
      const files = readdirSync(`content/knowledge/${section}`);
      expect(
        files.filter(isDocumentFile).length,
        `${section} has at least 5 documents`,
      ).toBeGreaterThanOrEqual(5);
    }
    expect(await listPolicies()).toHaveLength(9);
  });

  it("keeps only section folders and its instructions at the root", () => {
    expect(readdirSync("content/knowledge").sort()).toEqual(
      ["AGENTS.md", "CLAUDE.md", ...SECTIONS].sort(),
    );
  });

  it("starts its sections at ##, at least 2 of them, each unique in the document", async () => {
    for (const doc of await allDocuments()) {
      expect(doc.body, doc.path).not.toMatch(/^# /m);
      const hs = headings(doc.body);
      expect(hs.length, doc.path).toBeGreaterThanOrEqual(2);
      expect(new Set(hs).size, `${doc.path} repeats a heading`).toBe(hs.length);
    }
  });

  it("writes headings that stand on their own: no bare 'Overview' or 'Other'", async () => {
    // A search returns a heading on its own, so it must say what is under it.
    const vague =
      /^(overview|introduction|intro|other|misc|miscellaneous|notes|details|more|general|faq|summary)$/i;
    for (const doc of await allDocuments()) {
      for (const h of headings(doc.body)) {
        expect(h, `${doc.path}: "${h}"`).not.toMatch(vague);
        expect(h.split(/\s+/).length, `${doc.path}: "${h}"`).toBeGreaterThan(1);
      }
    }
  });

  it("links only to pages that exist, and to policies that exist", async () => {
    const routes = appRoutes();
    const slugs = new Set((await listPolicies()).map((p) => p.slug));
    for (const doc of await allDocuments()) {
      for (const target of links(doc.body)) {
        if (!target.startsWith("/")) continue;
        expect(
          routeFor(target, routes),
          `${doc.path} → ${target}`,
        ).toBeDefined();
        const slug = target.match(/^\/policies\/([^/?#]+)/)?.[1];
        if (slug) expect(slugs, `${doc.path} → ${target}`).toContain(slug);
      }
    }
  });

  it("sends people only to teams that exist on the intake form", async () => {
    const teams = new Set(Object.values(TEAM_LABELS));
    for (const doc of await allDocuments()) {
      for (const m of doc.body.matchAll(/\*\*([A-Z][\w ]*)\*\* team/g)) {
        expect(teams, `${doc.path} names the ${m[1]} team`).toContain(m[1]);
      }
    }
  });

  it("was not last updated in the future", async () => {
    // The schema already rejects impossible days such as 2026-02-30.
    const today = new Date().toISOString().slice(0, 10);
    for (const doc of await allDocuments()) {
      expect(doc.updated <= today, `${doc.path}: ${doc.updated}`).toBe(true);
    }
  });

  it("has a title and a one-sentence summary unique to it", async () => {
    const docs = await listDocuments();
    const titles = docs.map((d) => d.title.toLowerCase());
    expect(new Set(titles).size).toBe(titles.length);
    for (const { path, summary } of docs) {
      expect(summary.length, path).toBeLessThanOrEqual(160);
      expect(summary, path).toMatch(/[.!?]$/);
      // One sentence: no full stop followed by a new sentence inside it.
      expect(summary, path).not.toMatch(/[.!?]\s+[A-Z]/);
    }
  });
});
