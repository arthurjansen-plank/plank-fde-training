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
  type ToolSet,
  type UIMessage,
} from "ai";

import { type AnthropicAuth, type ChatProvider, config } from "@/lib/config";
import {
  ANTHROPIC_MODELS,
  type Model,
  OPENAI_MODELS,
  costOf,
  signInToken,
} from "@/lib/providers";
import { SYSTEM_PROMPT } from "@/lib/system-prompt";
import { rateLimiter } from "@/lib/rate-limit";
import { type Tool } from "@/lib/tool";
import { customerTools } from "@/lib/tools";
import { traced } from "@/lib/tracing";

// The web chat (/api/chat) on Vercel's AI SDK. The terminal keeps its own
// loop in src/lib/providers.ts; both use the same model lists, system prompt
// and Day 7 tools, so a tool added to the registry reaches both.

// Which model the web chat uses (CHAT_PROVIDER and CHAT_MODEL).
type ModelSettings = { provider: ChatProvider; model: string | undefined };

// A tool loop stops after this many model calls, as in the terminal.
export const MAX_STEPS = 8;

const MODELS: Record<ChatProvider, readonly Model[]> = {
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

// The provider's small model: the cheapest on its Day 6 list. Background
// work (memories, summaries) runs on it, never on the chat's own model.
export function smallModelId(provider: ChatProvider): string {
  return [...MODELS[provider]].sort(
    (a, b) => a.inputPerMillion - b.inputPerMillion,
  )[0].id;
}

// The configured model, through its provider's AI SDK adapter; "small" is
// the same provider's small model. Claude signs in with ANTHROPIC_API_KEY,
// or, with ANTHROPIC_AUTH=login or no key, with the token of
// `ant auth login` (on your machine; Vercel needs the key). Every call it
// makes inside a withTrace is recorded (src/lib/tracing.ts).
export function chatModel(
  which: ModelSettings | "small" = config.chat,
  // auth: how Claude signs in, when not ANTHROPIC_AUTH (the terminal's --auth).
  options: { fetch?: typeof fetch; auth?: AnthropicAuth } = {},
): LanguageModel {
  const settings =
    which === "small"
      ? {
          provider: config.chat.provider,
          model: smallModelId(config.chat.provider),
        }
      : which;
  const id = chatModelId(settings);
  if (settings.provider === "openai") {
    return traced(
      createOpenAI({ apiKey: config.ai.openaiKey, fetch: options.fetch })(id),
    );
  }
  const key = config.ai.anthropicKey;
  const login = (options.auth ?? config.ai.anthropicAuth) === "login" || !key;
  return traced(
    createAnthropic({
      ...(login ? { authToken: signInToken() } : { apiKey: key }),
      fetch: options.fetch,
    })(id),
  );
}

// The tools a public visitor may run: customerTools(), the knowledge base's
// customer sections and nothing that writes or searches the web. As a
// second guard, a tool that writes (save_note, WB-40) is dropped even if a
// change ever added it there. The terminal gets employeeTools().
export const PRIVATE_TOOLS = new Set(["save_note"]);

export function publicTools(): Tool[] {
  return customerTools().filter((t) => !PRIVATE_TOOLS.has(t.name));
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
        execute: (input: Parameters<typeof t.run>[0]) => t.run(input),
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

// The history without its past reasoning. Claude's thinking blocks are
// signed against the system prompt they were made under, and ours changes
// between turns (what WorkBot remembers, the summary of earlier messages),
// so the API would refuse an old block with a 400. Every request drops all
// of them, the same way each time; reasoning inside one reply's tool loop
// is made and sent back within that request, so it stays.
export function withoutPastReasoning(messages: UIMessage[]): UIMessage[] {
  return messages.map((message) =>
    message.parts.some((part) => part.type === "reasoning")
      ? {
          ...message,
          parts: message.parts.filter((part) => part.type !== "reasoning"),
        }
      : message,
  );
}

// How long the newest question is, in characters: the text the visitor just
// typed, which the route caps.
export function questionLength(messages: UIMessage[]): number {
  const last = messages.findLast((m) => m.role === "user");
  return (last?.parts ?? [])
    .filter(isTextUIPart)
    .reduce((total, part) => total + part.text.length, 0);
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

// The end of a streamed reply: the assistant's finished message, and
// whether the visitor stopped it before the end.
export type ReplyEnd = { reply: UIMessage; aborted: boolean };

// Streams the reply as a UI message stream, the format useChat reads. The
// reply is capped at maxOutputTokens; the caller fits the history to the
// budget first (compact() in src/lib/context.ts). Its cost is reported when
// it ends. `system` is the prompt version to answer with. `notes` (what
// WorkBot remembers, the summary of earlier messages) go in a second system
// message: they change from turn to turn, so they must not sit in the part
// Anthropic caches, which ends at the cacheControl mark. onReplyEnd gets the
// reply once the stream is done.
export async function streamChat(options: {
  messages: UIMessage[];
  system?: string;
  notes?: string[];
  onReplyEnd?: (end: ReplyEnd) => void;
  conversationId?: string;
  model?: LanguageModel;
  tools?: ToolSet;
  signal?: AbortSignal;
  limits?: { maxOutputTokens: number };
  onCost?: (cost: ReplyCost) => void;
}): Promise<Response> {
  const tools = options.tools ?? chatTools();
  const limits = options.limits ?? config.chat;
  const model = options.model ?? chatModel();
  const modelId = typeof model === "string" ? model : model.modelId;
  const onCost = options.onCost ?? logCost;
  const notes = (options.notes ?? []).filter(Boolean).join("\n\n");
  const result = streamText({
    model,
    instructions: [
      {
        role: "system",
        content: options.system ?? SYSTEM_PROMPT,
        providerOptions: {
          anthropic: { cacheControl: { type: "ephemeral" } },
        },
      },
      // Only when there is something to say: the API refuses an empty text.
      ...(notes ? [{ role: "system" as const, content: notes }] : []),
    ],
    messages: await convertToModelMessages(
      withoutPastReasoning(options.messages),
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
    stream: toUIMessageStream({
      stream: result.stream,
      onEnd: ({ responseMessage, isAborted }) => {
        options.onReplyEnd?.({ reply: responseMessage, aborted: isAborted });
      },
    }),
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
