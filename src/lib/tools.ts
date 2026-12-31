import { z } from "zod";

import { cached } from "@/lib/cache";
import { CalculatorError, evaluate, formatNumber } from "@/lib/calculator";
import { config } from "@/lib/config";
import { contactTools } from "@/lib/contacts";
import type { Embedder } from "@/lib/embeddings";
import { customerSections, knowledgeTools } from "@/lib/knowledge-tools";
import { githubEnabled, githubTools } from "@/lib/github";
import { NOTE_MAX_LENGTH, saveNote } from "@/lib/notes";
import { type Access, allows } from "@/lib/roles";
import { type Tool, tool } from "@/lib/tool";
import { readPage, searchWeb, type WebOptions } from "@/lib/web";

// The tools WorkBot offers a model, and the two sets of them: one for
// employees (the terminal and the agents), one for customers (the public
// web chat). What a tool is lives in tool.ts.

export const calculator = tool({
  name: "calculator",
  description:
    'Evaluates an arithmetic expression exactly. Call it for any calculation, even a simple one, instead of working the numbers out yourself: totals, differences, percentages, unit costs. Supports + - * / % (remainder), ^ (power) and parentheses, e.g. "(1200 - 150) * 0.2" or "1234 * 5678".',
  access: "public",
  input: z.object({
    expression: z
      .string()
      .min(1)
      .max(500)
      .describe('The expression, e.g. "(1200 - 150) * 0.2".'),
  }),
  run({ expression }) {
    try {
      return `${expression} = ${formatNumber(evaluate(expression))}`;
    } catch (error) {
      if (error instanceof CalculatorError) {
        throw new Error(`${error.message} Fix the expression and try again.`);
      }
      throw error;
    }
  },
});

export const saveNoteTool = tool({
  name: "save_note",
  description:
    "Saves a short note for later, in WorkBot's database. Call it when the employee asks you to remember, note down or keep something (\"remember that my laptop request is urgent\"). Write the note so it makes sense on its own later. Don't call it for anything they didn't ask you to keep.",
  access: "agent",
  input: z.object({
    text: z
      .string()
      .min(1)
      .max(NOTE_MAX_LENGTH)
      .describe("The note, in one or a few sentences."),
  }),
  async run({ text }) {
    const note = await saveNote(text);
    return `Saved note ${note.id}.`;
  },
});

// readPage doesn't cut a page's title, and the cache holds on to it.
const TITLE_MAX_LENGTH = 300;

// A string of its own: a slice can keep the whole page it came from in memory.
const copy = (text: string) => Buffer.from(text, "utf16le").toString("utf16le");

// The time the page was fetched, with the date too when it isn't today (UTC).
function asOf(at: number, now: number) {
  const [date, time] = new Date(at).toISOString().split("T");
  const today = new Date(now).toISOString().startsWith(date);
  return `As of ${today ? "" : `${date} `}${time.slice(0, 5)} UTC:`;
}

export function readUrlTool({
  now = Date.now,
  ...options
}: WebOptions & { now?: () => number } = {}) {
  return tool({
    name: "read_url",
    description:
      "Fetches a public web page and returns its title and text (at most 8,000 characters). Call it when the employee shares a link or asks what a page says, or to read a search result before quoting it. Only public http(s) pages: local and private addresses are refused. The answer starts with when the page was fetched, as it may be a saved copy: tell the person that time.",
    access: "public",
    input: z.object({
      url: z.string().min(1).describe("The full URL, starting with https://."),
    }),
    async run({ url }, run) {
      const { value: page, at } = await cached(
        `read_url:${url}`,
        config.settings.pageMaxAgeMinutes * 60 * 1000,
        async (background) => {
          const page = await readPage(url, {
            ...options,
            signal: background ? undefined : run?.signal,
          });
          return {
            ...page,
            title: copy(page.title.slice(0, TITLE_MAX_LENGTH)),
            text: copy(page.text),
          };
        },
        { now, signal: run?.signal },
      );
      const header = page.title ? `${page.title}\n${page.url}` : page.url;
      const note = page.truncated ? "\n[Cut at 8,000 characters.]" : "";
      return `${asOf(at, now())}\n${header}\n\n${page.text || "(The page has no text.)"}${note}`;
    },
  });
}

export function webSearchTool(key: string, options: WebOptions = {}) {
  return tool({
    name: "web_search",
    description:
      "Searches the web (Brave Search) and returns titles, URLs and snippets. Call it for facts outside the company's documents that may be recent or that you are unsure of. Then read the best result with read_url before relying on it. Don't use it for company policies.",
    access: "public",
    input: z.object({
      query: z
        .string()
        .min(1)
        .max(200)
        .describe("A specific search query, a few words."),
    }),
    async run({ query }, run) {
      const results = await searchWeb(query, {
        key,
        fetch: options.fetch,
        signal: run?.signal,
      });
      if (results.length === 0) {
        return `No results for "${query}". Try fewer or more general words.`;
      }
      return results
        .map((r, i) => `${i + 1}. ${r.title}\n   ${r.url}\n   ${r.snippet}`)
        .join("\n");
    },
  });
}

export type ToolSetOptions = {
  braveSearchKey?: string;
  // The embedder find uses; embedder() (Voyage, with its key) by default,
  // null for words only.
  embedder?: Embedder | null;
  // The find, file and comment tools for tickets; on with a repository.
  tickets?: boolean;
};

const defaults = (): ToolSetOptions => ({
  braveSearchKey: config.braveSearchKey,
});

// For employees, in the terminal and the agents: the knowledge tools over
// every section, the calculator, page reading, notes, and web search with a
// Brave key.
export function employeeTools(options: ToolSetOptions = defaults()): Tool[] {
  return toolSet(options);
}

// The employee tools this role may use. No one signed in searches only the
// customer sections.
export function toolsFor(
  role: Access,
  options: ToolSetOptions = defaults(),
): Tool[] {
  const sections = allows(role, "viewer") ? undefined : customerSections;
  return toolSet(options, sections).filter((t) => allows(role, t.access));
}

function toolSet(
  options: ToolSetOptions,
  sections?: typeof customerSections,
): Tool[] {
  const tools = [
    ...knowledgeTools({ sections, embedder: options.embedder }),
    calculator,
    readUrlTool(),
    saveNoteTool,
  ] as Tool[];
  if (options.braveSearchKey) {
    tools.push(webSearchTool(options.braveSearchKey) as Tool);
  }
  if (options.tickets ?? githubEnabled()) tools.push(...githubTools());
  tools.push(...contactTools());
  return tools;
}

// For customers, in the public web chat: the knowledge tools over the
// customer sections only (faq, policies), the calculator and page reading.
// No notes (they write to the database) and no web search.
export function customerTools(
  options: Pick<ToolSetOptions, "embedder"> = {},
): Tool[] {
  return [
    ...knowledgeTools({
      sections: customerSections,
      embedder: options.embedder,
    }),
    calculator,
    readUrlTool(),
  ] as Tool[];
}
