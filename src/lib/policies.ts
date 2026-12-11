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

// Words too common to say anything about which policy a question is about.
const STOPWORDS = new Set(
  "a an and are can could do does for from have how i in is it its me my of on or our should that the their this to was we what when where which who why will with without you your".split(
    " ",
  ),
);

// A question's search words: lowercase, at least 3 letters, no stopwords, a
// plural's "s" dropped so "refunds" also finds "refund".
export function searchWords(question: string): string[] {
  const words = question
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w))
    .map((w) => (w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w));
  return [...new Set(words)];
}

export type PolicyMatch = {
  slug: string;
  title: string;
  score: number;
  // The policy's lines that hold a search word, in order (at most 5).
  lines: string[];
};

// The policies that mention the question's words, best first. Each line
// holding a search word counts 1; each search word in the title counts 3,
// since a title says what the whole policy is about. A plain keyword
// search, on purpose: the agent reads the policy it picks before it cites it.
export async function searchPolicies(question: string): Promise<PolicyMatch[]> {
  const words = searchWords(question);
  if (words.length === 0) return [];
  const has = (text: string) => {
    const lower = text.toLowerCase();
    return words.filter((w) => lower.includes(w)).length;
  };
  const summaries = await listPolicies();
  const policies = await Promise.all(summaries.map((p) => readPolicy(p.slug)));
  return policies
    .map((policy) => {
      const lines = policy.body
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line && has(line) > 0);
      return {
        slug: policy.slug,
        title: policy.title,
        score: lines.length + 3 * has(policy.title),
        lines: lines.slice(0, 5),
      };
    })
    .filter((match) => match.score > 0)
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
}
