import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  type LanguageModel,
  safeValidateUIMessages,
  streamText,
  toUIMessageStream,
  tool as aiTool,
  type ToolSet,
  type UIMessage,
} from "ai";

import { type ChatProvider, config } from "@/lib/config";
import { ANTHROPIC_MODELS, OPENAI_MODELS, signInToken } from "@/lib/providers";
import { SYSTEM_PROMPT } from "@/lib/system-prompt";
import { availableTools, type Tool } from "@/lib/tools";

// The web chat (/api/chat) on Vercel's AI SDK. The terminal keeps its own
// loop in src/lib/providers.ts; both use the same model lists, system prompt
// and Day 7 tools, so a tool added to the registry reaches both.

// A tool loop stops after this many model calls, as in the terminal.
export const MAX_STEPS = 8;

const MODELS: Record<ChatProvider, readonly { id: string }[]> = {
  anthropic: ANTHROPIC_MODELS,
  openai: OPENAI_MODELS,
};

// The model id the web chat uses: CHAT_MODEL, or the provider's default (the
// first in its Day 6 list). A CHAT_MODEL not in the provider's list (a typo,
// or the other provider's model) fails here, naming the choices, instead of
// as an error in the middle of a reply.
export function chatModelId(settings = config.chat): string {
  const ids = MODELS[settings.provider].map((m) => m.id);
  if (settings.model === undefined) return ids[0];
  if (!ids.includes(settings.model)) {
    throw new Error(
      `CHAT_MODEL "${settings.model}" is not on the ${settings.provider} list. Use one of: ${ids.join(", ")}.`,
    );
  }
  return settings.model;
}

// The configured model, through its provider's AI SDK adapter. Claude signs
// in with ANTHROPIC_API_KEY, or, with ANTHROPIC_AUTH=login or no key, with
// the token of `ant auth login` (on your machine; Vercel needs the key).
export function chatModel(
  settings = config.chat,
  options: { fetch?: typeof fetch } = {},
): LanguageModel {
  const id = chatModelId(settings);
  if (settings.provider === "openai") {
    return createOpenAI({ apiKey: config.ai.openaiKey, fetch: options.fetch })(
      id,
    );
  }
  const key = config.ai.anthropicKey;
  const login = config.ai.anthropicAuth === "login" || !key;
  return createAnthropic({
    ...(login ? { authToken: signInToken() } : { apiKey: key }),
    fetch: options.fetch,
  })(id);
}

// The registry's tools in the AI SDK's shape: the same schema and run() as
// the terminal. A tool that throws becomes an error result for the model.
export function chatTools(tools: Tool[] = availableTools()): ToolSet {
  return Object.fromEntries(
    tools.map((t) => [
      t.name,
      aiTool({
        description: t.description,
        inputSchema: t.input,
        execute: (input: unknown) => t.run(input),
      }),
    ]),
  );
}

// Checks messages from the browser against the tools: every message needs an
// id, a role and parts, and each tool part must match its tool's schema.
export async function validateChatMessages(
  messages: unknown,
  tools: ToolSet = chatTools(),
) {
  return safeValidateUIMessages({ messages, tools });
}

// Streams the reply as a UI message stream, the format useChat reads.
export async function streamChat(options: {
  messages: UIMessage[];
  model?: LanguageModel;
  tools?: ToolSet;
  signal?: AbortSignal;
}): Promise<Response> {
  const tools = options.tools ?? chatTools();
  const result = streamText({
    model: options.model ?? chatModel(),
    instructions: SYSTEM_PROMPT,
    messages: await convertToModelMessages(options.messages, { tools }),
    tools,
    stopWhen: isStepCount(MAX_STEPS),
    abortSignal: options.signal,
  });
  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
}
