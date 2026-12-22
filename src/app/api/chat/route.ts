import { after, type NextRequest } from "next/server";

import { config } from "@/lib/config";
import { compact, summaryNote } from "@/lib/context";
import { learnFromExchange, messageText, recallNote } from "@/lib/memory";
import { promptOf, SYSTEM } from "@/lib/prompts";
import { readJsonBody, tooLarge } from "@/lib/request-body";
import { modelFor } from "@/lib/routing";
import { withTrace } from "@/lib/tracing";
import { visitorId } from "@/lib/visitor";
import {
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

  // Whom this request's model calls are for, in the traces.
  const tenant = visitor ?? "anonymous";

  // Three reads before the reply, side by side: a long history fitted to the
  // token budget (the first message and the newest that fit word for word,
  // the middle as a summary), what WorkBot remembers about the visitor, and
  // the version of the system prompt this visitor gets.
  const [context, remembered, system] = await Promise.all([
    withTrace({ tenant, name: "summary" }, () =>
      compact(modelFor("summarize"), messages.data, config.chat.contextTokens, {
        signal: request.signal,
        conversationId: parsed.data.id,
      }),
    ),
    visitor ? recallNote(visitor) : "",
    promptOf(SYSTEM, tenant),
  ]);
  const earlier = summaryNote(context.summary);
  const trace = { tenant, name: "chat", prompt: system.label };

  // No visitor (curl, a script): nobody to remember, so no memory at all.
  if (!visitor) {
    return withTrace(trace, () =>
      streamChat({
        messages: context.messages,
        system: system.text,
        notes: [earlier],
        conversationId: parsed.data.id,
        signal: request.signal,
      }),
    );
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
  const response = await withTrace(trace, () =>
    streamChat({
      messages: context.messages,
      model: modelFor("chat"),
      system: system.text,
      notes: [remembered, earlier],
      onReplyEnd: replyEnded,
      conversationId: parsed.data.id,
      signal: request.signal,
    }),
  );
  after(async () => {
    const end = await ended;
    // Stopped, or no model answered: no exchange to learn from.
    const reply = end && messageText(end.reply);
    if (!end || end.aborted || !reply?.trim()) return;
    await withTrace({ tenant, name: "memory" }, () =>
      learnFromExchange(
        visitor,
        { user: question, assistant: reply },
        modelFor("extract"),
      ),
    );
  });

  return response;
}
