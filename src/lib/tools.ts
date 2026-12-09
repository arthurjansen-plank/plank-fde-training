import { z } from "zod";

import { CalculatorError, evaluate, formatNumber } from "@/lib/calculator";
import { NOTE_MAX_LENGTH, saveNote } from "@/lib/notes";

// The tools WorkBot can offer a model. A tool is a function in our code the
// model may ask to run: it picks one from the name and description, so the
// description says *when* to call it, not only what it does. The input is a
// Zod schema: providers send its JSON Schema to the API, and the tool loop
// parses the model's input with it before run() sees it.

export type Tool<Input = unknown> = {
  // snake_case, unique: what the model calls.
  name: string;
  description: string;
  input: z.ZodType<Input>;
  // The result, as text for the model. Throw to report a failure: the loop
  // sends the message back as an error result.
  run(input: Input): Promise<string>;
};

// Types run()'s input from the schema.
export function tool<Input>(definition: {
  name: string;
  description: string;
  input: z.ZodType<Input>;
  run(input: Input): Promise<string> | string;
}): Tool<Input> {
  return {
    ...definition,
    run: async (input) => definition.run(input),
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

// Every tool WorkBot offers a model.
export function availableTools(): Tool[] {
  return [calculator, saveNoteTool] as Tool[];
}
