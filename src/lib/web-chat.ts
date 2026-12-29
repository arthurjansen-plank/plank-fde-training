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

import { MODEL_UNREACHABLE } from "@/lib/chat-ui";
import { config } from "@/lib/config";
import { isTransient } from "@/lib/fallback";
import { costOf, pricedId } from "@/lib/providers";
import { modelFor } from "@/lib/routing";
import { SYSTEM_PROMPT } from "@/lib/system-prompt";
import { allow } from "@/lib/rate-limit";
import { type Tool } from "@/lib/tool";
import { customerTools } from "@/lib/tools";

// The web chat (/api/chat) on Vercel's AI SDK. The terminal keeps its own
// loop in src/lib/providers.ts; both use the same model lists, system prompt
// and Day 7 tools, so a tool added to the registry reaches both.

// A tool loop stops after this many model calls, as in the terminal.
export const MAX_STEPS = 8;

// The tools a public visitor may run: customerTools(), the knowledge base's
// customer sections and nothing that writes or searches the web. As a
// second guard, a tool that writes (save_note, WB-40) is dropped even if a
// change ever added it there. The terminal gets employeeTools().
export const PRIVATE_TOOLS = new Set([
  "save_note",
  "find_ticket",
  "file_ticket",
  "comment_on_ticket",
  "find_contact",
]);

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
  const model = options.model ?? modelFor("chat");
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
    onEnd: ({ totalUsage, response }) => {
      const answered = pricedId(modelId, response.modelId);
      onCost({
        conversationId: options.conversationId ?? "unknown",
        model: answered,
        inputTokens: totalUsage.inputTokens ?? 0,
        outputTokens: totalUsage.outputTokens ?? 0,
        dollars: costOf(answered, totalUsage),
      });
    },
  });
  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      onError: replyErrorText,
      // A tool's own error text still reaches the model and the page.
      redactToolErrors: false,
      onEnd: ({ responseMessage, isAborted }) => {
        options.onReplyEnd?.({ reply: responseMessage, aborted: isAborted });
      },
    }),
  });
}

// What the page shows when a reply fails: words a person can act on when every
// model is down, and nothing from the error itself otherwise (a provider's
// message can quote the request).
export function replyErrorText(error: unknown): string {
  return isTransient(error) ? MODEL_UNREACHABLE : "The reply failed.";
}

// --- how often one visitor may ask ------------------------------------------

// A visitor is their `visitor` cookie; clearing it gives a new one, so the IP
// gets a limit of its own, looser because people can share one (an office).
export const IP_LIMIT_FACTOR = 3;

// Counts a chat request. undefined when it may go on, or the seconds to wait.
export function chatRetryAfter(who: {
  visitor?: string;
  ip?: string;
}): number | undefined {
  const { limit, per } = config.chat.rateLimit;
  for (const [kind, id, factor] of [
    ["visitor", who.visitor, 1],
    ["ip", who.ip, IP_LIMIT_FACTOR],
  ] as const) {
    if (!id) continue;
    const result = allow(`${kind}:${id}`, { limit: limit * factor, per });
    if (!result.ok) return result.retryAfterSeconds;
  }
  return undefined;
}
