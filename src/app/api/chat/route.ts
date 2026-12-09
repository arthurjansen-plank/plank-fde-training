import type { NextRequest } from "next/server";

import { streamChat, validateChatMessages } from "@/lib/web-chat";

import { type ErrorResponse, PostRequest } from "./types";

// /api/chat: the web chat. Answers a UI message stream (Server-Sent Events)
// that useChat reads; src/lib/web-chat.ts holds the model, tools and loop.

function badRequest(issues: ErrorResponse["issues"]): Response {
  const body: ErrorResponse = { error: "Invalid request", issues };
  return Response.json(body, { status: 400 });
}

// POST /api/chat: stream the reply to the conversation, or 400.
export async function POST(request: NextRequest): Promise<Response> {
  const json: unknown = await request.json().catch(() => null);
  const parsed = PostRequest.safeParse(json);
  if (!parsed.success) return badRequest(parsed.error.issues);

  const messages = await validateChatMessages(parsed.data.messages);
  if (!messages.success) {
    return badRequest([
      { code: "custom", path: ["messages"], message: messages.error.message },
    ]);
  }

  return streamChat({ messages: messages.data, signal: request.signal });
}
