import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";

import { config } from "@/lib/config";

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
};

export type Usage = { inputTokens: number; outputTokens: number };

// A model and its published price, in dollars per million tokens.
export type Model = {
  id: string;
  inputPerMillion: number;
  outputPerMillion: number;
};

export type ProviderName = "anthropic" | "openai";

export type Provider = {
  name: ProviderName;
  // The first model is the default.
  models: readonly Model[];
  // Streams one reply: onText gets each piece of text as it arrives, and the
  // promise resolves with the tokens used once the reply is complete.
  stream(
    completion: Completion,
    onText: (text: string) => void,
  ): Promise<Usage>;
};

export const DEFAULT_MAX_TOKENS = 16_000;

// The SDK retries rate limits (429), overloaded servers (529) and other
// server errors this many times, with exponential backoff, before failing.
export const MAX_RETRIES = 3;

type ProviderOptions = {
  apiKey?: string;
  // Tests pass a fake fetch, so no request reaches the network.
  fetch?: typeof fetch;
};

// Anthropic's prices, from its pricing page (Haiku: prompts up to 100K tokens).
export const ANTHROPIC_MODELS: readonly Model[] = [
  { id: "claude-opus-5-5", inputPerMillion: 4, outputPerMillion: 20 },
  { id: "claude-sonnet-5-5", inputPerMillion: 2, outputPerMillion: 10 },
  { id: "claude-haiku-5-5", inputPerMillion: 0.1, outputPerMillion: 0.5 },
];

// OpenAI's standard prices, from its pricing page.
export const OPENAI_MODELS: readonly Model[] = [
  { id: "gpt-5.4-mini", inputPerMillion: 0.75, outputPerMillion: 4.5 },
  { id: "gpt-5.4", inputPerMillion: 2.5, outputPerMillion: 15 },
  { id: "gpt-5.4-nano", inputPerMillion: 0.2, outputPerMillion: 1.25 },
];

// Creates a value once, on first use. The SDK clients are made on the first
// stream(), so a provider without its key still lists its models.
function once<T>(make: () => T): () => T {
  let value: T | undefined;
  return () => (value ??= make());
}

export function anthropic(options: ProviderOptions = {}): Provider {
  const client = once(
    () =>
      new Anthropic({
        apiKey: options.apiKey ?? config.ai.anthropicKey,
        fetch: options.fetch,
        maxRetries: MAX_RETRIES,
      }),
  );

  return {
    name: "anthropic",
    models: ANTHROPIC_MODELS,
    async stream(completion, onText) {
      if (completion.temperature !== undefined) {
        throw new Error(
          "Claude models don't take a temperature; set the effort instead.",
        );
      }
      const stream = client().messages.stream({
        model: completion.model,
        max_tokens: completion.maxTokens ?? DEFAULT_MAX_TOKENS,
        system: completion.system,
        messages: completion.messages,
        ...(completion.effort && {
          output_config: { effort: completion.effort },
        }),
      });
      stream.on("text", onText);
      // The final message adds up the usage the stream reported: input on
      // message_start, the final output count on message_delta.
      const { usage } = await stream.finalMessage();
      return {
        inputTokens:
          usage.input_tokens +
          (usage.cache_creation_input_tokens ?? 0) +
          (usage.cache_read_input_tokens ?? 0),
        outputTokens: usage.output_tokens,
      };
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
    async stream(completion, onText) {
      const stream = await client().responses.create({
        model: completion.model,
        instructions: completion.system,
        input: completion.messages.map(({ role, content }) => ({
          role,
          content,
        })),
        max_output_tokens: completion.maxTokens ?? DEFAULT_MAX_TOKENS,
        ...(completion.effort && {
          reasoning: { effort: completion.effort },
        }),
        ...(completion.temperature !== undefined && {
          temperature: completion.temperature,
        }),
        // WorkBot keeps the conversation itself; OpenAI needn't store it.
        store: false,
        stream: true,
      });

      for await (const event of stream) {
        if (event.type === "response.output_text.delta") {
          onText(event.delta);
        } else if (event.type === "response.completed") {
          // The usage arrives once, on the completed response.
          const usage = event.response.usage;
          return {
            inputTokens: usage?.input_tokens ?? 0,
            outputTokens: usage?.output_tokens ?? 0,
          };
        } else if (
          event.type === "response.failed" ||
          event.type === "response.incomplete"
        ) {
          const reason =
            event.response.error?.message ??
            event.response.incomplete_details?.reason ??
            "unknown reason";
          throw new Error(`OpenAI stopped the reply: ${reason}`);
        } else if (event.type === "error") {
          throw new Error(`OpenAI stream error: ${event.message}`);
        }
      }
      throw new Error("OpenAI's stream ended before the reply completed.");
    },
  };
}
