import {
  DocumentFrontMatter,
  getDocument,
  type KnowledgeDocument,
  listDocuments,
  parseDocument,
} from "@/lib/knowledge";

// Company policies: the policies section of the knowledge base
// (content/knowledge/policies/<slug>.md), read through knowledge.ts. The
// /policies pages, the research chain and the policy search use this view;
// it keeps the slug-based names they were written against.

// The front matter every policy must have: the same as every document.
export const PolicyFrontMatter = DocumentFrontMatter;
export type PolicyFrontMatter = DocumentFrontMatter;

// What the list shows: the front matter and where the policy lives.
export type PolicySummary = PolicyFrontMatter & { slug: string };

// A whole policy: its summary plus the Markdown body.
export type Policy = PolicySummary & { body: string };

function asPolicy({
  slug,
  title,
  summary,
  owner,
  updated,
  body,
}: KnowledgeDocument): Policy {
  return { slug, title, summary, owner, updated, body };
}

// Reads one policy file's text. Throws an Error that names the file when
// something is wrong.
export function parsePolicy(slug: string, source: string): Policy {
  return asPolicy(parseDocument(`policies/${slug}`, source));
}

// Every policy, by title. The files only change with a deploy, so the
// result is cached and the pages that use it are prerendered.
export async function listPolicies(): Promise<PolicySummary[]> {
  "use cache";
  const docs = await listDocuments(["policies"]);
  return docs.map(({ slug, title, summary, owner, updated }) => ({
    slug,
    title,
    summary,
    owner,
    updated,
  }));
}

// One policy, or null when no policy has that slug.
export async function getPolicy(slug: string): Promise<Policy | null> {
  "use cache";
  const doc = await getDocument(`policies/${slug}`);
  return doc && asPolicy(doc);
}
