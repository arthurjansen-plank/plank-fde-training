import type { NextRequest } from "next/server";

import { VISITOR_COOKIE } from "@/proxy";
import {
  chatRetryAfter,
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

function tooManyRequests(retryAfter: number): Response {
  const body: RateLimitResponse = { error: "Too many requests", retryAfter };
  return Response.json(body, {
    status: 429,
    headers: { "Retry-After": String(retryAfter) },
  });
}

// POST /api/chat: stream the reply to the conversation; 400 for a bad body,
// 429 when this visitor asked too often.
export async function POST(request: NextRequest): Promise<Response> {
  const retryAfter = chatRetryAfter({
    visitor: request.cookies.get(VISITOR_COOKIE)?.value,
    ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
  });
  if (retryAfter !== undefined) return tooManyRequests(retryAfter);

  const json: unknown = await request.json().catch(() => null);
  const parsed = PostRequest.safeParse(json);
  if (!parsed.success) return badRequest(parsed.error.issues);

  const messages = await validateChatMessages(parsed.data.messages);
  if (!messages.success) {
    return badRequest([
      { code: "custom", path: ["messages"], message: messages.error.message },
    ]);
  }

  return streamChat({
    messages: messages.data,
    conversationId: parsed.data.id,
    signal: request.signal,
  });
}
