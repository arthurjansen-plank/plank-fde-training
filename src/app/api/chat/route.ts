import type { NextRequest } from "next/server";

import { VISITOR_COOKIE } from "@/proxy";
import { config } from "@/lib/config";
import { readJsonBody, tooLarge } from "@/lib/request-body";
import {
  chatRetryAfter,
  questionLength,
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
  const retryAfter = chatRetryAfter({
    visitor: request.cookies.get(VISITOR_COOKIE)?.value,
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

  return streamChat({
    messages: messages.data,
    conversationId: parsed.data.id,
    signal: request.signal,
  });
}
