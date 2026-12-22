import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";

import { type AnthropicAuth, config } from "@/lib/config";
import { inputJsonSchema, type Tool } from "@/lib/tool";

// One interface for every model provider. Each SDK has its own request and
// response shapes; a Provider hides them, so the rest of WorkBot asks for a
// completion the same way on Anthropic or OpenAI and gets text and tokens back.

// A turn of the conversation. The system prompt travels apart from it.
export type Message = { role: "user" | "assistant"; content: string };

// How hard a reasoning model thinks before it answers. Claude reads it as
// output_config.effort, OpenAI's reasoning models as reasoning.effort.
export const EFFORTS = ["low", "medium", "high"] as const;
export type Effort = (typeof EFFORTS)[number];

export type Completion = {
  model: string;
  system: string;
  messages: Message[];
  // The longest reply allowed, in tokens.
  maxTokens?: number;
  effort?: Effort;
  // 0 to 1. Only models that still take it: the current Claude models
  // refuse it, so anthropic() throws instead of sending it.
  temperature?: number;
  // Tools the model may call (src/lib/tools.ts). With tools, stream() runs
  // a loop: the model asks for tools, WorkBot runs them and sends the
  // results back, until the model answers in text.
  tools?: readonly Tool[];
};

// One tool call, after it ran: what the model asked and what it got back.
export type ToolCall = {
  name: string;
  input: unknown;
  result: string;
  isError: boolean;
};

export type StreamEvents = {
  // Each piece of the reply's text, as it arrives.
  text(delta: string): void;
  // Each tool call, once it has run.
  tool?(call: ToolCall): void;
};

export type Usage = { inputTokens: number; outputTokens: number };

// A model and its published price, in dollars per million tokens.
export type Model = {
  id: string;
  inputPerMillion: number;
  outputPerMillion: number;
  // An input token read from the provider's prompt cache; the input price
  // when left out.
  cachedPerMillion?: number;
};

export type ProviderName = "anthropic" | "openai";

export type Provider = {
  name: ProviderName;
  // The first model is the default.
  models: readonly Model[];
  // Streams one reply, running any tools the model calls, and resolves with
  // the tokens used by every call of the turn.
  stream(completion: Completion, events: StreamEvents): Promise<Usage>;
};

export const DEFAULT_MAX_TOKENS = 16_000;

// The SDK retries rate limits (429), overloaded servers (529) and other
// server errors this many times, with exponential backoff, before failing.
export const MAX_RETRIES = 3;

// Rounds of tool calls in one turn, at most. After the last one, a final
// call goes out with tools switched off (tool_choice "none"), so the model
// answers with the results it has instead of losing them.
export const MAX_TOOL_ROUNDS = 8;

// Runs one tool call for either provider. Whatever goes wrong (an unknown
// tool, input that doesn't match the schema, a tool that throws) becomes an
// error result for the model to read, never an exception, so the model can
// correct itself.
export async function runTool(
  tools: readonly Tool[],
  name: string,
  input: unknown,
): Promise<ToolCall> {
  const fail = (result: string): ToolCall => ({
    name,
    input,
    result,
    isError: true,
  });
  const tool = tools.find((t) => t.name === name);
  if (!tool) {
    return fail(
      `There is no tool named "${name}". Available: ${tools.map((t) => t.name).join(", ")}.`,
    );
  }
  const parsed = tool.input.safeParse(input);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "input"}: ${issue.message}`)
      .join("; ");
    return fail(`Invalid input for ${name}: ${issues}. Fix it and call again.`);
  }
  try {
    return { name, input, result: await tool.run(parsed.data), isError: false };
  } catch (error) {
    return fail(error instanceof Error ? error.message : String(error));
  }
}

function addUsage(total: Usage, more: Usage): Usage {
  return {
    inputTokens: total.inputTokens + more.inputTokens,
    outputTokens: total.outputTokens + more.outputTokens,
  };
}

const NO_USAGE: Usage = { inputTokens: 0, outputTokens: 0 };

function tooManyRounds(): Error {
  return new Error(
    `The model kept asking for tools after ${MAX_TOOL_ROUNDS} rounds; the turn was stopped.`,
  );
}

type ProviderOptions = {
  apiKey?: string;
  // Anthropic only: sign in with the key (the default) or with `ant auth login`.
  // A key passed in apiKey always wins.
  auth?: AnthropicAuth;
  // Tests pass a fake fetch, so no request reaches the network.
  fetch?: typeof fetch;
};

// Anthropic's prices, from its pricing page (Haiku: prompts up to 100K tokens).
// The first model is the default (the web chat, /dashboards and the terminal):
// Haiku, the cheapest. ROUTES or /model picks a larger one.
export const ANTHROPIC_MODELS: readonly Model[] = [
  {
    id: "claude-haiku-5-5",
    inputPerMillion: 0.1,
    outputPerMillion: 0.5,
    cachedPerMillion: 0.01,
  },
  {
    id: "claude-sonnet-5-5",
    inputPerMillion: 2,
    outputPerMillion: 10,
    cachedPerMillion: 0.1,
  },
  {
    id: "claude-opus-5-5",
    inputPerMillion: 4,
    outputPerMillion: 20,
    cachedPerMillion: 0.2,
  },
];

// OpenAI's standard prices, from its pricing page.
export const OPENAI_MODELS: readonly Model[] = [
  {
    id: "gpt-5.4-mini",
    inputPerMillion: 0.75,
    outputPerMillion: 4.5,
    cachedPerMillion: 0.075,
  },
  {
    id: "gpt-5.4",
    inputPerMillion: 2.5,
    outputPerMillion: 15,
    cachedPerMillion: 0.25,
  },
  {
    id: "gpt-5.4-nano",
    inputPerMillion: 0.2,
    outputPerMillion: 1.25,
    cachedPerMillion: 0.02,
  },
];

// Each provider's 2 sizes, which src/lib/routing.ts routes tasks to: a route
// names a provider and a size, never a model id.
export const MODEL_SIZES = {
  anthropic: { small: "claude-haiku-5-5", large: "claude-sonnet-5-5" },
  openai: { small: "gpt-5.4-nano", large: "gpt-5.4" },
} as const;

// Writing a token to Anthropic's cache costs this much of the input price.
// OpenAI caches on its own and reports no writes.
const CACHE_WRITE = 1.25;

// A model's price, from the lists above; undefined for a model not listed.
export function priceOf(modelId: string): Model | undefined {
  return [...ANTHROPIC_MODELS, ...OPENAI_MODELS].find((m) => m.id === modelId);
}

// The id to price a call by: the model that answered, which a fallback may
// have changed (routing.ts chains a task's models), when it is listed; else
// the one asked.
export function pricedId(asked: string, answered: string | undefined): string {
  return answered && priceOf(answered) ? answered : asked;
}

// What a model's tokens cost in dollars, from its price per million tokens:
// a reply, an agent's run, a browser agent's step. Undefined for a model with
// no listed price. The usage has the AI SDK's shape: inputTokens counts every
// input token, and the details say how many came from the cache or went to it.
export function costOf(
  modelId: string,
  usage: {
    inputTokens?: number;
    outputTokens?: number;
    inputTokenDetails?: { cacheReadTokens?: number; cacheWriteTokens?: number };
  },
): number | undefined {
  const model = priceOf(modelId);
  if (!model) return undefined;
  const read = usage.inputTokenDetails?.cacheReadTokens ?? 0;
  const written = usage.inputTokenDetails?.cacheWriteTokens ?? 0;
  const fresh = (usage.inputTokens ?? 0) - read - written;
  return (
    (fresh * model.inputPerMillion +
      read * (model.cachedPerMillion ?? model.inputPerMillion) +
      written * model.inputPerMillion * CACHE_WRITE +
      (usage.outputTokens ?? 0) * model.outputPerMillion) /
    1_000_000
  );
}

// Creates a value once, on first use. The SDK clients are made on the first
// stream(), so a provider without its key still lists its models.
function once<T>(make: () => T): () => T {
  let value: T | undefined;
  return () => (value ??= make());
}

// The profile `ant auth login` writes when no --profile is given.
export const LOGIN_PROFILE = "default";

// A failed sign-in (no profile, a token that can't be renewed, a 401) says
// how to sign in again, instead of only the SDK's message.
function signInError(error: unknown): unknown {
  const failed =
    error instanceof Anthropic.AnthropicError &&
    (!(error instanceof Anthropic.APIError) || error.status === 401);
  if (!failed) return error;
  return new Error(
    `The browser sign-in failed: ${error.message} Sign in with: ant auth login`,
    { cause: error },
  );
}

// The browser sign-in as a bearer token, for code that can't use the SDK
// client: the AI SDK adapter in src/lib/web-chat.ts. Each call reads the
// sign-in, and the SDK renews the token when it is about to expire.
export function signInToken(): () => Promise<string> {
  const client = once(() => new Anthropic({ profile: LOGIN_PROFILE }));
  return async () => {
    try {
      const sdk = client();
      // The profile loads lazily; building a request waits for it.
      if (!sdk.credentials) {
        await sdk.buildRequest({ method: "get", path: "/v1/models" });
      }
      const credentials = sdk.credentials;
      if (!credentials) {
        throw new Anthropic.AnthropicError(
          `Profile "${LOGIN_PROFILE}" has no sign-in.`,
        );
      }
      return (await credentials()).token;
    } catch (error) {
      throw signInError(error);
    }
  };
}

export function anthropic(options: ProviderOptions = {}): Provider {
  const login =
    options.apiKey === undefined &&
    (options.auth ?? config.ai.anthropicAuth) === "login";
  const client = once(
    () =>
      new Anthropic({
        // The profile, as a constructor option, overrides ANTHROPIC_API_KEY.
        ...(login
          ? { profile: LOGIN_PROFILE }
          : { apiKey: options.apiKey ?? config.ai.anthropicKey }),
        fetch: options.fetch,
        maxRetries: MAX_RETRIES,
      }),
  );

  const provider: Provider = {
    name: "anthropic",
    models: ANTHROPIC_MODELS,
    async stream(completion, events) {
      if (completion.temperature !== undefined) {
        throw new Error(
          "Claude models don't take a temperature; set the effort instead.",
        );
      }
      const tools = completion.tools ?? [];
      const messages: Anthropic.MessageParam[] = [...completion.messages];
      let total = NO_USAGE;

      for (let round = 0; round <= MAX_TOOL_ROUNDS; round += 1) {
        const final = round === MAX_TOOL_ROUNDS;
        const stream = client().messages.stream({
          model: completion.model,
          max_tokens: completion.maxTokens ?? DEFAULT_MAX_TOKENS,
          system: completion.system,
          messages,
          ...(completion.effort && {
            output_config: { effort: completion.effort },
          }),
          ...(tools.length > 0 && {
            tools: tools.map((tool) => ({
              name: tool.name,
              description: tool.description,
              input_schema: inputJsonSchema(tool) as Anthropic.Tool.InputSchema,
            })),
            ...(final && { tool_choice: { type: "none" as const } }),
          }),
        });
        stream.on("text", (delta) => events.text(delta));
        // The final message adds up the usage the stream reported: input on
        // message_start, the final output count on message_delta.
        const message = await stream.finalMessage();
        const { usage } = message;
        total = addUsage(total, {
          inputTokens:
            usage.input_tokens +
            (usage.cache_creation_input_tokens ?? 0) +
            (usage.cache_read_input_tokens ?? 0),
          outputTokens: usage.output_tokens,
        });

        // Only "tool_use" continues. Anything else ends the turn, max_tokens
        // included: a call cut off mid-input is never run.
        if (message.stop_reason !== "tool_use") return total;
        if (final) throw tooManyRounds();

        const calls = message.content.filter(
          (block): block is Anthropic.ToolUseBlock => block.type === "tool_use",
        );
        const results = await Promise.all(
          calls.map(async (block) => {
            const call = await runTool(tools, block.name, block.input);
            events.tool?.(call);
            return {
              type: "tool_result" as const,
              tool_use_id: block.id,
              content: call.result,
              ...(call.isError && { is_error: true }),
            };
          }),
        );
        messages.push(
          { role: "assistant", content: message.content },
          { role: "user", content: results },
        );
      }
      throw tooManyRounds();
    },
  };
  if (!login) return provider;
  return {
    ...provider,
    async stream(completion, events) {
      try {
        return await provider.stream(completion, events);
      } catch (error) {
        throw signInError(error);
      }
    },
  };
}

export function openai(options: ProviderOptions = {}): Provider {
  const client = once(() => {
    const apiKey = options.apiKey ?? config.ai.openaiKey;
    if (!apiKey) {
      throw new Error("OPENAI_API_KEY is not set: add it to .env.local.");
    }
    return new OpenAI({
      apiKey,
      fetch: options.fetch,
      maxRetries: MAX_RETRIES,
    });
  });

  return {
    name: "openai",
    models: OPENAI_MODELS,
    async stream(completion, events) {
      const tools = completion.tools ?? [];
      const input: OpenAI.Responses.ResponseInputItem[] =
        completion.messages.map(({ role, content }) => ({ role, content }));
      let total = NO_USAGE;

      for (let round = 0; round <= MAX_TOOL_ROUNDS; round += 1) {
        const final = round === MAX_TOOL_ROUNDS;
        const stream = await client().responses.create({
          model: completion.model,
          instructions: completion.system,
          input,
          max_output_tokens: completion.maxTokens ?? DEFAULT_MAX_TOKENS,
          ...(completion.effort && {
            reasoning: { effort: completion.effort },
          }),
          ...(completion.temperature !== undefined && {
            temperature: completion.temperature,
          }),
          ...(tools.length > 0 && {
            tools: tools.map((tool) => ({
              type: "function" as const,
              name: tool.name,
              description: tool.description,
              parameters: inputJsonSchema(tool),
              strict: false,
            })),
            ...(final && { tool_choice: "none" as const }),
            // store is false, so the reasoning travels back encrypted: a
            // reasoning model needs it to carry on after a tool call.
            include: ["reasoning.encrypted_content" as const],
          }),
          // WorkBot keeps the conversation itself; OpenAI needn't store it.
          store: false,
          stream: true,
        });

        let output: OpenAI.Responses.ResponseOutputItem[] | undefined;
        for await (const event of stream) {
          if (event.type === "response.output_text.delta") {
            events.text(event.delta);
          } else if (event.type === "response.completed") {
            // The usage arrives once, on the completed response.
            const usage = event.response.usage;
            total = addUsage(total, {
              inputTokens: usage?.input_tokens ?? 0,
              outputTokens: usage?.output_tokens ?? 0,
            });
            output = event.response.output;
          } else if (
            event.type === "response.failed" ||
            event.type === "response.incomplete"
          ) {
            // Cut off (max_output_tokens) or failed: nothing in it runs.
            const reason =
              event.response.error?.message ??
              event.response.incomplete_details?.reason ??
              "unknown reason";
            throw new Error(`OpenAI stopped the reply: ${reason}`);
          } else if (event.type === "error") {
            throw new Error(`OpenAI stream error: ${event.message}`);
          }
        }
        if (!output) {
          throw new Error("OpenAI's stream ended before the reply completed.");
        }

        const calls = output.filter(
          (item): item is OpenAI.Responses.ResponseFunctionToolCall =>
            item.type === "function_call",
        );
        if (calls.length === 0) return total;
        if (final) throw tooManyRounds();

        // The whole output goes back (reasoning, text and calls), then one
        // function_call_output per call, matched by call_id.
        input.push(...output.map(asInput));
        const results = await Promise.all(
          calls.map(async (item) => {
            const call = await runTool(tools, item.name, parseArguments(item));
            events.tool?.(call);
            return {
              type: "function_call_output" as const,
              call_id: item.call_id,
              output: call.isError ? `Error: ${call.result}` : call.result,
            };
          }),
        );
        input.push(...results);
      }
      throw tooManyRounds();
    },
  };
}

// The model's arguments are a JSON string; broken JSON reaches the tool's
// schema as a string, which refuses it with a message the model can read.
function parseArguments(item: OpenAI.Responses.ResponseFunctionToolCall) {
  try {
    return JSON.parse(item.arguments) as unknown;
  } catch {
    return item.arguments;
  }
}

// An output item sent back as input. With store false, OpenAI keeps no item
// to look up by id, so ids are dropped, except on reasoning items, which
// carry their encrypted content.
function asInput(
  item: OpenAI.Responses.ResponseOutputItem,
): OpenAI.Responses.ResponseInputItem {
  if (item.type === "reasoning") return item;
  const copy: Record<string, unknown> = { ...item };
  delete copy.id;
  return copy as unknown as OpenAI.Responses.ResponseInputItem;
}
