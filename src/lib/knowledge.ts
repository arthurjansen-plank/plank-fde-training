import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

import { parse as parseYaml } from "yaml";
import { z } from "zod";

// The company knowledge base: one Markdown file per document in
// content/knowledge/<section>/<slug>.md, with YAML front matter between two
// `---` lines at the top and `##` sections below. This is the only module
// that reads those files (policies.ts is a view of its policies section). It
// checks every front matter with the schema below, so a bad file fails the
// build and the tests.

// Resolved from the folder Next.js and Vitest run in: the project root.
const KNOWLEDGE_DIR = path.resolve("content", "knowledge");

// The sections, each a folder. Who may read which is decided where the
// tools are built, not here.
export const SECTIONS = ["policies", "manuals", "it", "faq", "people"] as const;
export type Section = (typeof SECTIONS)[number];

// Lowercase words joined by single hyphens, such as "remote-work".
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// The front matter every document must have.
export const DocumentFrontMatter = z.strictObject({
  title: z.string().trim().min(1, "title is required"),
  summary: z.string().trim().min(1, "summary is required"),
  owner: z.string().trim().min(1, "owner is required"),
  // The day the document last changed, as YYYY-MM-DD.
  updated: z.iso.date("updated must be a date such as 2026-01-31"),
});
export type DocumentFrontMatter = z.infer<typeof DocumentFrontMatter>;

// What a listing shows: the front matter and where the document lives.
// `path` is "<section>/<slug>", such as "policies/refunds".
export type DocumentSummary = DocumentFrontMatter & {
  path: string;
  section: Section;
  slug: string;
};

// A whole document: its summary plus the Markdown body.
export type KnowledgeDocument = DocumentSummary & { body: string };

// "<section>/<slug>" split and checked, or null when it isn't one: checked
// before any file is read, so a path can never leave the folder.
export function parsePath(
  docPath: string,
): { section: Section; slug: string } | null {
  const [section, slug, ...rest] = docPath.split("/");
  if (rest.length > 0 || !slug || !SLUG.test(slug)) return null;
  if (!(SECTIONS as readonly string[]).includes(section)) return null;
  return { section: section as Section, slug };
}

const FRONT_MATTER = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;

// Splits a file into front matter and body, and validates the front matter.
// Throws an Error that names the file when something is wrong.
export function parseDocument(
  docPath: string,
  source: string,
): KnowledgeDocument {
  const file = `content/knowledge/${docPath}.md`;
  const where = parsePath(docPath);
  if (!where) {
    throw new Error(
      `${file}: the file must sit in a section folder (${SECTIONS.join(", ")}) and be named with lowercase words joined by hyphens`,
    );
  }

  const match = FRONT_MATTER.exec(source);
  if (!match) {
    throw new Error(`${file}: front matter between --- lines is missing`);
  }

  let data: unknown;
  try {
    data = parseYaml(match[1]);
  } catch (error) {
    throw new Error(`${file}: front matter is not valid YAML`, {
      cause: error,
    });
  }

  const result = DocumentFrontMatter.safeParse(data);
  if (!result.success) {
    const issues = result.error.issues
      .map(
        (issue) =>
          `${issue.path.join(".") || "front matter"}: ${issue.message}`,
      )
      .join("; ");
    throw new Error(`${file}: ${issues}`);
  }

  return {
    path: docPath,
    ...where,
    ...result.data,
    body: source.slice(match[0].length).trim(),
  };
}

// Every .md file in a section folder is a document, except CLAUDE.md: the
// instructions for writing them.
export function isDocumentFile(name: string): boolean {
  return name.endsWith(".md") && name !== "CLAUDE.md";
}

async function readDocument(docPath: string): Promise<KnowledgeDocument> {
  const source = await readFile(
    path.join(KNOWLEDGE_DIR, `${docPath}.md`),
    "utf8",
  );
  return parseDocument(docPath, source);
}

// The documents of the given sections (all of them by default), by section
// in SECTIONS order, then by title.
export async function listDocuments(
  sections: readonly Section[] = SECTIONS,
): Promise<DocumentSummary[]> {
  const lists = await Promise.all(
    SECTIONS.filter((section) => sections.includes(section)).map(
      async (section) => {
        const files = await readdir(path.join(KNOWLEDGE_DIR, section));
        const docs = await Promise.all(
          files
            .filter(isDocumentFile)
            .map((name) => readDocument(`${section}/${name.slice(0, -3)}`)),
        );
        return docs
          .map(({ path, section, slug, title, summary, owner, updated }) => ({
            path,
            section,
            slug,
            title,
            summary,
            owner,
            updated,
          }))
          .sort((a, b) => a.title.localeCompare(b.title));
      },
    ),
  );
  return lists.flat();
}

// One document by "<section>/<slug>", or null when there is none.
export async function getDocument(
  docPath: string,
): Promise<KnowledgeDocument | null> {
  if (!parsePath(docPath)) return null;
  try {
    return await readDocument(docPath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}
