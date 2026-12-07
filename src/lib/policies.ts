import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

import { parse as parseYaml } from "yaml";
import { z } from "zod";

// Company policies: one Markdown file each in content/policies/, named
// <slug>.md, with YAML front matter between two `---` lines at the top.
// This is the only module that reads those files; it checks every front
// matter with the schema below, so a bad file fails the build and the tests.

// Resolved from the folder Next.js and Vitest run in: the project root.
const POLICIES_DIR = path.resolve("content", "policies");

// Lowercase words joined by single hyphens, such as "remote-work".
// Checked before any file is read, so a slug can never leave the folder.
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// The front matter every policy must have.
export const PolicyFrontMatter = z.strictObject({
  title: z.string().trim().min(1, "title is required"),
  summary: z.string().trim().min(1, "summary is required"),
  owner: z.string().trim().min(1, "owner is required"),
  // The day the policy last changed, as YYYY-MM-DD.
  updated: z.iso.date("updated must be a date such as 2026-01-31"),
});

export type PolicyFrontMatter = z.infer<typeof PolicyFrontMatter>;

// What the list shows: the front matter and where the policy lives.
export type PolicySummary = PolicyFrontMatter & { slug: string };

// A whole policy: its summary plus the Markdown body.
export type Policy = PolicySummary & { body: string };

const FRONT_MATTER = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;

// Splits a file into front matter and body, and validates the front matter.
// Throws an Error that names the file when something is wrong.
export function parsePolicy(slug: string, source: string): Policy {
  const file = `content/policies/${slug}.md`;
  if (!SLUG.test(slug)) {
    throw new Error(
      `${file}: the file name must be lowercase words joined by hyphens`,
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

  const result = PolicyFrontMatter.safeParse(data);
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
    slug,
    ...result.data,
    body: source.slice(match[0].length).trim(),
  };
}

// Every .md file in the folder is a policy, except CLAUDE.md: the
// instructions for writing them.
export function isPolicyFile(name: string): boolean {
  return name.endsWith(".md") && name !== "CLAUDE.md";
}

async function readPolicy(slug: string): Promise<Policy> {
  const source = await readFile(path.join(POLICIES_DIR, `${slug}.md`), "utf8");
  return parsePolicy(slug, source);
}

// Every policy, by title. The files only change with a deploy, so the
// result is cached and the pages that use it are prerendered.
export async function listPolicies(): Promise<PolicySummary[]> {
  "use cache";
  const files = await readdir(POLICIES_DIR);
  const slugs = files
    .filter(isPolicyFile)
    .map((name) => name.slice(0, -".md".length));
  const policies = await Promise.all(slugs.map(readPolicy));
  return policies
    .map(({ slug, title, summary, owner, updated }) => ({
      slug,
      title,
      summary,
      owner,
      updated,
    }))
    .sort((a, b) => a.title.localeCompare(b.title));
}

// One policy, or null when no policy has that slug.
export async function getPolicy(slug: string): Promise<Policy | null> {
  "use cache";
  const known = await listPolicies();
  if (!known.some((policy) => policy.slug === slug)) return null;
  return readPolicy(slug);
}
