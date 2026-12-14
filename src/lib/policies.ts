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

async function readPolicy(slug: string): Promise<Policy> {
  const policy = await getPolicy(slug);
  if (!policy) throw new Error(`No policy named ${slug}`);
  return policy;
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
