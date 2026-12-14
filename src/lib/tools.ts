import { z } from "zod";

import { CalculatorError, evaluate, formatNumber } from "@/lib/calculator";
import { config } from "@/lib/config";
import { NOTE_MAX_LENGTH, saveNote } from "@/lib/notes";
import { readPage, searchWeb, type WebOptions } from "@/lib/web";

// The tools WorkBot can offer a model. A tool is a function in our code the
// model may ask to run: it picks one from the name and description, so the
// description says *when* to call it, not only what it does. The input is a
// Zod schema: providers send its JSON Schema to the API, and the tool loop
// parses the model's input with it before run() sees it.

// The input is always a Zod object: the APIs take an object schema, and the
// Claude Agent SDK builds a tool from the object's fields (its .shape).
export type Tool<Shape extends z.ZodRawShape = z.ZodRawShape> = {
  // snake_case, unique: what the model calls.
  name: string;
  description: string;
  input: z.ZodObject<Shape>;
  // The result, as text for the model. Throw to report a failure: the loop
  // sends the message back as an error result. `signal`, when given, aborts
  // when the caller stops waiting (an agent's time limit): pass it on to any
  // fetch, so the work stops too.
  run(
    input: z.infer<z.ZodObject<Shape>>,
    options?: ToolRunOptions,
  ): Promise<string>;
};

export type ToolRunOptions = { signal?: AbortSignal };

// Types run()'s input from the schema.
export function tool<Shape extends z.ZodRawShape>(definition: {
  name: string;
  description: string;
  input: z.ZodObject<Shape>;
  run(
    input: z.infer<z.ZodObject<Shape>>,
    options?: ToolRunOptions,
  ): Promise<string> | string;
}): Tool<Shape> {
  return {
    ...definition,
    run: async (input, options) => definition.run(input, options),
  };
}

// The JSON Schema of a tool's input, as both APIs take it.
export function inputJsonSchema(tool: Tool): Record<string, unknown> {
  // Drop "$schema" (the dialect URL): the APIs want the schema itself.
  const schema: Record<string, unknown> = { ...z.toJSONSchema(tool.input) };
  delete schema.$schema;
  return schema;
}

export const calculator = tool({
  name: "calculator",
  description:
    'Evaluates an arithmetic expression exactly. Call it for any calculation, even a simple one, instead of working the numbers out yourself: totals, differences, percentages, unit costs. Supports + - * / % (remainder), ^ (power) and parentheses, e.g. "(1200 - 150) * 0.2" or "1234 * 5678".',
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

export function readUrlTool(options: WebOptions = {}) {
  return tool({
    name: "read_url",
    description:
      "Fetches a public web page and returns its title and text (at most 8,000 characters). Call it when the employee shares a link or asks what a page says, or to read a search result before quoting it. Only public http(s) pages: local and private addresses are refused.",
    input: z.object({
      url: z.string().min(1).describe("The full URL, starting with https://."),
    }),
    async run({ url }, run) {
      const page = await readPage(url, { ...options, signal: run?.signal });
      const header = page.title ? `${page.title}\n${page.url}` : page.url;
      const note = page.truncated ? "\n[Cut at 8,000 characters.]" : "";
      return `${header}\n\n${page.text || "(The page has no text.)"}${note}`;
    },
  });
}

export function webSearchTool(key: string, options: WebOptions = {}) {
  return tool({
    name: "web_search",
    description:
      "Searches the web (Brave Search) and returns titles, URLs and snippets. Call it for facts outside the company's documents that may be recent or that you are unsure of. Then read the best result with read_url before relying on it. Don't use it for company policies.",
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

// Every tool WorkBot offers a model. web_search only with a Brave key.
export function availableTools(
  options: { braveSearchKey?: string } = {
    braveSearchKey: config.braveSearchKey,
  },
): Tool[] {
  const tools = [calculator, saveNoteTool, readUrlTool()] as Tool[];
  if (options.braveSearchKey) {
    tools.push(webSearchTool(options.braveSearchKey) as Tool);
  }
  return tools;
}
