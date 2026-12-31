import { z } from "zod";

import { embedder as defaultEmbedder, type Embedder } from "@/lib/embeddings";
import { type Finding, saveFindingTool } from "@/lib/investigate";
import { find, getDocument } from "@/lib/knowledge";
import { type Tool, tool } from "@/lib/tool";
import { readUrlTool, webSearchTool } from "@/lib/tools";

// The one tool set every framework in the comparison wraps: web_search,
// read_url, save_finding and write_report, filling a notebook. Without a
// Brave key the "web" is the knowledge base, at knowledge:// addresses.

export type Notebook = { findings: Finding[]; report: string | null };

export const newNotebook = (): Notebook => ({ findings: [], report: null });

export type ResearchToolOptions = {
  braveSearchKey?: string;
  // The embedder the search uses without a key; embedder() by default, null
  // for words only.
  embedder?: Embedder | null;
  fetch?: typeof fetch;
};

const SCHEME = "knowledge://";
const HITS = 5;

// web_search without a key. It reads every section, so it is not public.
function knowledgeSearchTool(options: ResearchToolOptions) {
  return tool({
    name: "web_search",
    access: "viewer",
    description:
      "Searches the company's documents and returns titles, headings and knowledge:// addresses. Call it to find facts, then read the best result with read_url before relying on it.",
    input: z.object({
      query: z
        .string()
        .min(1)
        .max(200)
        .describe("A specific search query, a few words."),
    }),
    async run({ query }) {
      const { hits } = await find(
        query,
        options.embedder === null
          ? undefined
          : (options.embedder ?? defaultEmbedder()),
        undefined,
        HITS,
      );
      if (hits.length === 0) {
        return `No results for "${query}". Try fewer or more general words.`;
      }
      return hits
        .map(
          (h, i) =>
            `${i + 1}. ${h.title} › ${h.heading}\n   ${SCHEME}${h.path}`,
        )
        .join("\n");
    },
  });
}

// read_url, which also reads the addresses the knowledge search gives.
function notebookReadUrlTool(options: ResearchToolOptions) {
  const web = readUrlTool({ fetch: options.fetch });
  return tool({
    name: web.name,
    access: "viewer",
    description: `${web.description} Also reads a ${SCHEME} address from web_search.`,
    input: web.input,
    async run({ url }, run) {
      if (!url.startsWith(SCHEME)) return web.run({ url }, run);
      const doc = await getDocument(url.slice(SCHEME.length));
      return doc
        ? `${doc.title}\n${url}\n\n${doc.body}`
        : `No such document: ${url}`;
    },
  });
}

function writeReportTool(notebook: Notebook) {
  return tool({
    name: "write_report",
    access: "viewer",
    description:
      "Writes the final report. Call it once, last: the answer first, then the reasons, each fact with its source in brackets.",
    input: z.object({
      report: z.string().min(1).max(8_000).describe("The report, in Markdown."),
    }),
    run({ report }) {
      notebook.report = report;
      return "Report written.";
    },
  });
}

export function researchTools(
  notebook: Notebook,
  options: ResearchToolOptions = {},
): Tool[] {
  const search = options.braveSearchKey
    ? webSearchTool(options.braveSearchKey, { fetch: options.fetch })
    : knowledgeSearchTool(options);
  return [
    search,
    notebookReadUrlTool(options),
    saveFindingTool(notebook.findings),
    writeReportTool(notebook),
  ] as Tool[];
}
