import { z } from "zod";

import { type Embedder, embedder as defaultEmbedder } from "@/lib/embeddings";
import {
  anchorOf,
  chunksOf,
  FIND_LIMIT,
  find,
  getDocument,
  grep,
  listDocuments,
  parsePath,
} from "@/lib/knowledge";
import { SECTIONS, type Section } from "@/lib/knowledge-model";
import type { Access } from "@/lib/roles";
import { type Tool, tool } from "@/lib/tool";
import { customer } from "@/lib/customer";

// The knowledge base as a filesystem a model can explore, from coarse to
// fine: find locates the right places, ls shows a document's shape, cat
// reads one section, grep finds an exact phrase. They are not real files:
// each tool runs a search or reads a document through knowledge.ts, and
// returns only what was asked for.
//
// Paths look like files: "policies" (a section), "policies/refunds" (a
// document), "policies/refunds#who-can-refund-what" (one ## section, as find
// returns it). A tool set is built for some sections and sees nothing
// outside them: a path elsewhere is "not found", the same as one that
// doesn't exist, so a reader can't even learn it is there.

// What a customer may read (content/customers/<id>.json): the public web chat gets
// only these.
export const customerSections: readonly Section[] = customer.customerSections;

const PATH = z.string().max(200);

type Where =
  | { kind: "root" }
  | { kind: "section"; section: Section }
  | { kind: "document"; path: string; anchor?: string };

// Reads a path within the allowed sections, or undefined when it names
// nothing there.
// Leading and trailing slashes don't matter: "/policies/" is "policies".
function locate(raw: string, sections: readonly Section[]): Where | undefined {
  const [docPart, anchor] = raw
    .trim()
    .replace(/^\/+|\/+$/g, "")
    .split("#", 2);
  if (docPart === "")
    return anchor === undefined ? { kind: "root" } : undefined;
  if (!docPart.includes("/")) {
    const section = docPart as Section;
    return sections.includes(section) && anchor === undefined
      ? { kind: "section", section }
      : undefined;
  }
  const where = parsePath(docPart);
  if (!where || !sections.includes(where.section)) return undefined;
  return { kind: "document", path: docPart, anchor: anchor || undefined };
}

const notFound = (path: string) =>
  new Error(
    `Nothing at "${path}". Run ls with path "/" to see the sections, or find to search.`,
  );

// The first words of a chunk, on one line, for a list of hits.
const preview = (text: string, length = 160) => {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > length ? `${line.slice(0, length - 1)}…` : line;
};

export type KnowledgeToolOptions = {
  // The sections these tools may see; every section by default.
  sections?: readonly Section[];
  // The embedder find uses; Voyage AI when VOYAGE_API_KEY is set, read when
  // find runs. null: search by words only.
  embedder?: Embedder | null;
};

// find, ls, cat and grep over the given sections.
export function knowledgeTools(options: KnowledgeToolOptions = {}): Tool[] {
  const sections = SECTIONS.filter((s) =>
    (options.sections ?? SECTIONS).includes(s),
  );
  const where = sections.join(", ");
  // Anyone may read the customer sections; the rest needs a sign-in.
  const access: Access = sections.every((s) => customerSections.includes(s))
    ? "public"
    : "viewer";

  const findTool = tool({
    name: "find",
    access,
    description: `Searches the company knowledge base (sections: ${where}) for the sections closest to a question, by meaning when embeddings are available, otherwise by words. Returns up to ${FIND_LIMIT} hits, best first, each with its path ("<section>/<document>#<heading>"), a score from 0 to 1 and its first words. Call it first for any question about the company, then read the best hits with cat before you rely on them.`,
    input: z.object({
      query: z
        .string()
        .min(1)
        .max(300)
        .describe(
          "The question, in plain words, e.g. 'who approves a refund over $200'.",
        ),
      limit: z
        .number()
        .int()
        .min(1)
        .max(FIND_LIMIT)
        .default(FIND_LIMIT)
        .describe(`How many hits, at most ${FIND_LIMIT}.`),
    }),
    async run({ query, limit }) {
      const { mode, hits } = await find(
        query,
        options.embedder === null
          ? undefined
          : (options.embedder ?? defaultEmbedder()),
        sections,
        limit,
      );
      if (hits.length === 0) {
        return `Nothing matches "${query}". Try other words, or ls to browse.`;
      }
      return [
        `${hits.length} hits, ranked by ${mode}:`,
        ...hits.map(
          (h, i) =>
            `${i + 1}. ${h.id} (score ${h.score})\n   ${h.title} › ${h.heading}: ${preview(h.text)}`,
        ),
      ].join("\n");
    },
  });

  const lsTool = tool({
    name: "ls",
    access,
    description: `Lists what is at a path in the knowledge base: "/" lists the sections (${where}), a section such as "policies" lists its documents with their summaries, a document such as "policies/refunds" lists its sections' paths. Call it to see what exists or a document's shape before reading it with cat.`,
    input: z.object({
      path: PATH.default("/").describe(
        'A section, a document or "/", e.g. "policies" or "policies/refunds".',
      ),
    }),
    async run({ path }) {
      const at = locate(path, sections);
      if (!at) throw notFound(path);
      if (at.kind === "root") {
        const docs = await listDocuments(sections);
        return sections
          .map(
            (s) =>
              `${s}/ (${docs.filter((d) => d.section === s).length} documents)`,
          )
          .join("\n");
      }
      if (at.kind === "section") {
        const docs = await listDocuments([at.section]);
        return docs
          .map((d) => `${d.path}: ${d.title}. ${d.summary}`)
          .join("\n");
      }
      if (at.anchor) throw notFound(path);
      const doc = await getDocument(at.path);
      if (!doc) throw notFound(path);
      return [
        `${doc.title} (${doc.path}), owner ${doc.owner}, updated ${doc.updated}:`,
        ...chunksOf(doc).map((c) => `${c.id}  ${c.heading}`),
      ].join("\n");
    },
  });

  const catTool = tool({
    name: "cat",
    access,
    description:
      'Reads the knowledge base: one section by its path ("policies/refunds#who-can-refund-what", as find and ls give it) or a whole document ("policies/refunds"). Call it on a hit from find before you quote or rely on it; cite the path you read.',
    input: z.object({
      path: PATH.min(1).describe(
        "A section's path with its \"#heading\", or a document's path.",
      ),
    }),
    async run({ path }) {
      const at = locate(path, sections);
      if (!at || at.kind !== "document") throw notFound(path);
      const doc = await getDocument(at.path);
      if (!doc) throw notFound(path);
      if (!at.anchor) {
        return `# ${doc.title} (${doc.path})\nOwner: ${doc.owner}. Updated: ${doc.updated}.\n\n${doc.body}`;
      }
      const chunk = chunksOf(doc).find(
        (c) => c.id === `${doc.path}#${anchorOf(at.anchor!)}`,
      );
      if (!chunk) throw notFound(path);
      return `# ${doc.title} › ${chunk.heading} (${chunk.id})\n\n${chunk.text}`;
    },
  });

  const grepTool = tool({
    name: "grep",
    access,
    description:
      'Finds the lines that match a regular expression (case ignored) in the knowledge base, or in one document. Returns each line with its section\'s path. Call it for an exact figure, name or phrase that find may rank low, such as "US\\$200" or "restocking fee".',
    input: z.object({
      pattern: z
        .string()
        .min(1)
        .max(200)
        .describe(
          'A regular expression, e.g. "restocking fee" or "\\\\b30 days".',
        ),
      path: PATH.optional().describe(
        'Only this document, e.g. "faq/returns". Leave it out to search everything.',
      ),
    }),
    async run({ pattern, path }) {
      let docPath: string | undefined;
      if (path) {
        const at = locate(path, sections);
        if (!at || at.kind !== "document" || at.anchor) throw notFound(path);
        docPath = at.path;
      }
      const matches = await grep(pattern, docPath, sections);
      if (matches.length === 0) {
        return `No line matches /${pattern}/${path ? ` in ${path}` : ""}.`;
      }
      return matches
        .map((m) => `${m.path}#${anchorOf(m.heading)}:${m.line}: ${m.text}`)
        .join("\n");
    },
  });

  return [findTool, lsTool, catTool, grepTool] as Tool[];
}
