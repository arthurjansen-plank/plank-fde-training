import type { NextRequest } from "next/server";

import { VISITOR_COOKIE } from "@/proxy";
import { config } from "@/lib/config";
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

function tooLarge(): Response {
  const body: ErrorResponse = {
    error: "Request too large",
    issues: [
      {
        code: "custom",
        path: [],
        message: `The body is larger than ${config.chat.maxBodyBytes} bytes.`,
      },
    ],
  };
  return Response.json(body, { status: 413 });
}

// The body as JSON, or null when it is broken; undefined when it is larger
// than maxBodyBytes. It reads the stream and stops past the cap, so a body
// with no Content-Length (or a false one) is never held whole in memory.
async function readBody(request: NextRequest): Promise<unknown> {
  const max = config.chat.maxBodyBytes;
  if (Number(request.headers.get("content-length") ?? 0) > max)
    return undefined;
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (request.body) {
    const reader = request.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) {
        await reader.cancel();
        return undefined;
      }
      chunks.push(value);
    }
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } catch {
    return null;
  }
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

  const json = await readBody(request);
  if (json === undefined) return tooLarge();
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
