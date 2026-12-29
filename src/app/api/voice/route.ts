import type { NextRequest } from "next/server";

import { track } from "@/lib/analytics";
import { readJsonBody, tooLarge } from "@/lib/request-body";
import { withTrace } from "@/lib/tracing";
import { visitorId } from "@/lib/visitor";
import { voiceTurn } from "@/lib/voice";
import { modelFor } from "@/lib/routing";
import { chatRetryAfter } from "@/lib/web-chat";
import { customer } from "@/lib/customer";

import {
  type ErrorResponse,
  type FailureResponse,
  MAX_BODY_BYTES,
  PostRequest,
  type RateLimitResponse,
  type VoiceResponse,
} from "./types";

// /api/voice: the voice line's next line. src/lib/voice.ts holds the logic:
// the small model asks a question or says it knows enough, and then the
// caller's words are filed through intake.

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

// POST /api/voice: 200 with the next line; 400 for a bad body, 413 for a
// body too big, 429 when this visitor or IP asked too often (the web chat's
// limit, since every turn is a model call), 502 when the model failed.
export async function POST(request: NextRequest): Promise<Response> {
  const retryAfter = chatRetryAfter({
    visitor: await visitorId(request),
    ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
  });
  if (retryAfter !== undefined) return tooManyRequests(retryAfter);

  const json = await readJsonBody(request, MAX_BODY_BYTES);
  if (json === undefined) return tooLarge(MAX_BODY_BYTES);
  const parsed = PostRequest.safeParse(json);
  if (!parsed.success) return badRequest(parsed.error.issues);

  let turn;
  try {
    turn = await withTrace({ tenant: "api", name: "voice" }, () =>
      voiceTurn(parsed.data.turns, modelFor("chat"), {
        signal: request.signal,
      }),
    );
  } catch (error) {
    console.error("Voice turn failed:", error);
    const body: FailureResponse = {
      error: `${customer.assistant} could not answer. Try again, or file it on /requests/new.`,
    };
    return Response.json(body, { status: 502 });
  }

  if (turn.request) {
    await track("request_submitted", {
      requestId: turn.request.id,
      team: turn.request.team,
      channel: "voice",
    });
  }
  const body: VoiceResponse = turn;
  return Response.json(body, { headers: { "Cache-Control": "no-store" } });
}
