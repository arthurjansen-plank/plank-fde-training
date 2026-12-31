import { z } from "zod";

import type { Access } from "@/lib/roles";

// What a tool is: a function in our code a model may ask to run. It picks
// one from the name and description, so the description says *when* to call
// it, not only what it does. The input is a Zod schema: providers send its
// JSON Schema to the API, and run() parses the model's input with it, so
// the schema's defaults and limits hold for every caller (the tool loops,
// the AI SDK, the Claude Agent SDK, a test).

// The input is always a Zod object: the APIs take an object schema, and the
// Claude Agent SDK builds a tool from the object's fields (its .shape).
export type Tool<Shape extends z.ZodRawShape = z.ZodRawShape> = {
  // snake_case, unique: what the model calls.
  name: string;
  description: string;
  // The lowest role that may call it.
  access: Access;
  input: z.ZodObject<Shape>;
  // The result, as text for the model. Throw to report a failure: the loop
  // sends the message back as an error result. `signal`, when given, aborts
  // when the caller stops waiting (an agent's time limit): pass it on to any
  // fetch, so the work stops too.
  run(
    input: z.input<z.ZodObject<Shape>>,
    options?: ToolRunOptions,
  ): Promise<string>;
};

export type ToolRunOptions = { signal?: AbortSignal };

// Builds a tool whose run() parses its input first: an invalid input throws
// (an error result for the model), and defaults are filled in.
export function tool<Shape extends z.ZodRawShape>(definition: {
  name: string;
  description: string;
  access: Access;
  input: z.ZodObject<Shape>;
  run(
    input: z.output<z.ZodObject<Shape>>,
    options?: ToolRunOptions,
  ): Promise<string> | string;
}): Tool<Shape> {
  return {
    ...definition,
    run: async (input, options) =>
      definition.run(definition.input.parse(input), options),
  };
}

// The JSON Schema of a tool's input, as both APIs take it.
export function inputJsonSchema(tool: Tool): Record<string, unknown> {
  // Drop "$schema" (the dialect URL): the APIs want the schema itself.
  const schema: Record<string, unknown> = { ...z.toJSONSchema(tool.input) };
  delete schema.$schema;
  return schema;
}
