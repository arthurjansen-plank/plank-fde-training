import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  isTextUIPart,
  type LanguageModel,
  safeValidateUIMessages,
  streamText,
  toUIMessageStream,
  tool as aiTool,
  type LanguageModelUsage,
  type ToolSet,
  type UIMessage,
} from "ai";

import { type ChatProvider, config } from "@/lib/config";
import { ANTHROPIC_MODELS, OPENAI_MODELS, signInToken } from "@/lib/providers";
import { SYSTEM_PROMPT } from "@/lib/system-prompt";
import { rateLimiter } from "@/lib/rate-limit";
import { availableTools, type Tool } from "@/lib/tools";

// The web chat (/api/chat) on Vercel's AI SDK. The terminal keeps its own
// loop in src/lib/providers.ts; both use the same model lists, system prompt
// and Day 7 tools, so a tool added to the registry reaches both.

// Which model the web chat uses (CHAT_PROVIDER and CHAT_MODEL).
type ModelSettings = { provider: ChatProvider; model: string | undefined };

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
export function chatModelId(settings: ModelSettings = config.chat): string {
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
  settings: ModelSettings = config.chat,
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

// The tools a public visitor may run: every tool but save_note, which
// writes to the database (WB-40). The terminal keeps them all.
export const PRIVATE_TOOLS = new Set(["save_note"]);

export function publicTools(): Tool[] {
  return availableTools().filter((t) => !PRIVATE_TOOLS.has(t.name));
}

// The registry's tools in the AI SDK's shape: the same schema and run() as
// the terminal. A tool that throws becomes an error result for the model.
export function chatTools(tools: Tool[] = publicTools()): ToolSet {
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

// The last `max` messages, starting at a question: what the model sees of a
// long conversation, so one request can't send an endless history.
export function trimMessages(messages: UIMessage[], max: number): UIMessage[] {
  const recent = messages.slice(-max);
  const firstQuestion = recent.findIndex((m) => m.role === "user");
  return firstQuestion === -1 ? recent : recent.slice(firstQuestion);
}

// How long the newest question is, in characters: the text the visitor just
// typed, which the route caps.
export function questionLength(messages: UIMessage[]): number {
  const last = messages.findLast((m) => m.role === "user");
  return (last?.parts ?? [])
    .filter(isTextUIPart)
    .reduce((total, part) => total + part.text.length, 0);
}

// What a reply cost in dollars, from the model's price per million tokens.
// Undefined for a model with no listed price.
export function costOf(
  modelId: string,
  usage: Pick<LanguageModelUsage, "inputTokens" | "outputTokens">,
): number | undefined {
  const model = [...ANTHROPIC_MODELS, ...OPENAI_MODELS].find(
    (m) => m.id === modelId,
  );
  if (!model) return undefined;
  return (
    ((usage.inputTokens ?? 0) * model.inputPerMillion +
      (usage.outputTokens ?? 0) * model.outputPerMillion) /
    1_000_000
  );
}

export type ReplyCost = {
  conversationId: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  dollars: number | undefined;
};

// One line per reply in the server log: ids and numbers, never the text.
export function logCost(cost: ReplyCost): void {
  console.info(`chat cost ${JSON.stringify(cost)}`);
}

// Streams the reply as a UI message stream, the format useChat reads. The
// reply is capped at maxOutputTokens and sees only the last maxMessages;
// its cost is reported when it ends.
export async function streamChat(options: {
  messages: UIMessage[];
  conversationId?: string;
  model?: LanguageModel;
  tools?: ToolSet;
  signal?: AbortSignal;
  limits?: { maxOutputTokens: number; maxMessages: number };
  onCost?: (cost: ReplyCost) => void;
}): Promise<Response> {
  const tools = options.tools ?? chatTools();
  const limits = options.limits ?? config.chat;
  const model = options.model ?? chatModel();
  const modelId = typeof model === "string" ? model : model.modelId;
  const onCost = options.onCost ?? logCost;
  const result = streamText({
    model,
    instructions: SYSTEM_PROMPT,
    messages: await convertToModelMessages(
      trimMessages(options.messages, limits.maxMessages),
      { tools },
    ),
    tools,
    stopWhen: isStepCount(MAX_STEPS),
    maxOutputTokens: limits.maxOutputTokens,
    abortSignal: options.signal,
    onEnd: ({ totalUsage }) => {
      onCost({
        conversationId: options.conversationId ?? "unknown",
        model: modelId,
        inputTokens: totalUsage.inputTokens ?? 0,
        outputTokens: totalUsage.outputTokens ?? 0,
        dollars: costOf(modelId, totalUsage),
      });
    },
  });
  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
}

// --- how often one visitor may ask ------------------------------------------

// A visitor is their `visitor` cookie; clearing it gives a new one, so the IP
// gets a limit of its own, looser because people can share one (an office).
export const IP_LIMIT_FACTOR = 3;

const byVisitor = rateLimiter({
  limit: config.chat.rateLimit.requests,
  windowMs: config.chat.rateLimit.windowMs,
});
const byIp = rateLimiter({
  limit: config.chat.rateLimit.requests * IP_LIMIT_FACTOR,
  windowMs: config.chat.rateLimit.windowMs,
});

// Counts a chat request. undefined when it may go on, or the seconds to wait.
export function chatRetryAfter(who: {
  visitor?: string;
  ip?: string;
}): number | undefined {
  for (const [limiter, key] of [
    [byVisitor, who.visitor],
    [byIp, who.ip],
  ] as const) {
    if (!key) continue;
    const result = limiter.hit(key);
    if (!result.ok) return result.retryAfterSeconds;
  }
  return undefined;
}
