import { after, type NextRequest } from "next/server";

import { config } from "@/lib/config";
import {
  learnFromExchange,
  listMemories,
  MAX_NOTE_MEMORIES,
  memoryNote,
  messageText,
} from "@/lib/memory";
import { readJsonBody, tooLarge } from "@/lib/request-body";
import { visitorId } from "@/lib/visitor";
import {
  chatModel,
  chatRetryAfter,
  questionLength,
  type ReplyEnd,
  streamChat,
  validateChatMessages,
} from "@/lib/web-chat";

import {
  type ErrorResponse,
  PostRequest,
  type RateLimitResponse,
} from "./types";

// /api/chat: the web chat. Answers a UI message stream (Server-Sent Events)
// that useChat reads; src/lib/web-chat.ts holds the model, tools and loop.

function badRequest(issues: ErrorResponse["issues"]): Response {
  const body: ErrorResponse = { error: "Invalid request", issues };
  return Response.json(body, { status: 400 });
}

// A reply with a tool loop (up to 8 model calls) can outlast Vercel's
// default function time, so the route may run for a minute.
export const maxDuration = 60;

function tooManyRequests(retryAfter: number): Response {
  const body: RateLimitResponse = { error: "Too many requests", retryAfter };
  return Response.json(body, {
    status: 429,
    headers: { "Retry-After": String(retryAfter) },
  });
}

// POST /api/chat: stream the reply to the conversation; 400 for a bad body
// or a question too long, 413 for a body too big, 429 when this visitor asked
// too often.
export async function POST(request: NextRequest): Promise<Response> {
  const visitor = await visitorId(request);
  const retryAfter = chatRetryAfter({
    visitor,
    ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
  });
  if (retryAfter !== undefined) return tooManyRequests(retryAfter);

  const json = await readJsonBody(request, config.chat.maxBodyBytes);
  if (json === undefined) return tooLarge(config.chat.maxBodyBytes);
  const parsed = PostRequest.safeParse(json);
  if (!parsed.success) return badRequest(parsed.error.issues);

  const messages = await validateChatMessages(parsed.data.messages);
  if (!messages.success) {
    return badRequest([
      { code: "custom", path: ["messages"], message: messages.error.message },
    ]);
  }

  if (questionLength(messages.data) > config.chat.maxQuestionChars) {
    return badRequest([
      {
        code: "custom",
        path: ["messages"],
        message: `The question is longer than ${config.chat.maxQuestionChars} characters.`,
      },
    ]);
  }

  // No visitor (curl, a script): nobody to remember, so no memory at all.
  if (!visitor) {
    return streamChat({
      messages: messages.data,
      conversationId: parsed.data.id,
      signal: request.signal,
    });
  }

  // Once the reply is sent, a small model reads the exchange and stores
  // what it learned. The stream's end hands over the reply; after() waits
  // for it, so the visitor never waits for the extraction.
  let replyEnded: (end: ReplyEnd) => void = () => {};
  const ended = new Promise<ReplyEnd | undefined>((resolve) => {
    replyEnded = resolve;
    // A closed connection may never reach the stream's end: stop waiting.
    request.signal.addEventListener("abort", () => resolve(undefined));
  });
  const question = messageText(
    messages.data.findLast((m) => m.role === "user"),
  );
  const response = await streamChat({
    messages: messages.data,
    notes: [await rememberedNote(visitor)],
    onReplyEnd: replyEnded,
    conversationId: parsed.data.id,
    signal: request.signal,
  });
  after(async () => {
    const end = await ended;
    if (!end || end.aborted) return;
    await learnFromExchange(
      visitor,
      { user: question, assistant: messageText(end.reply) },
      chatModel("small"),
    );
  });

  return response;
}

// What WorkBot remembers about the visitor, for the instructions. A database
// that doesn't answer costs the memory, never the reply.
async function rememberedNote(visitor: string): Promise<string> {
  try {
    return memoryNote(await listMemories(visitor, MAX_NOTE_MEMORIES));
  } catch (error) {
    console.error("Memory: could not read the visitor's memories:", error);
    return "";
  }
}
