import type { NextRequest } from "next/server";

import { track } from "@/lib/analytics";
import { intake } from "@/lib/intake";
import { readJsonBody, tooLarge } from "@/lib/request-body";
import { withTrace } from "@/lib/tracing";
import { visitorId } from "@/lib/visitor";
import { modelFor } from "@/lib/routing";
import { chatRetryAfter } from "@/lib/web-chat";
import { customer } from "@/lib/customer";

import {
  type ErrorResponse,
  type FailureResponse,
  type IntakeResponse,
  MAX_BODY_BYTES,
  PostRequest,
  type RateLimitResponse,
} from "./types";

// /api/intake: a message becomes a request in the queue. src/lib/intake.ts
// holds the workflow: the small model triages it, then the request is filed.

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

// POST /api/intake: 201 with the request; 400 for a bad body, 413 for a body
// too big, 429 when this visitor asked too often (the web chat's limit), 502
// when the model could not triage the message (nothing is filed then).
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

  let created;
  try {
    created = await withTrace({ tenant: "api", name: "intake" }, () =>
      intake(parsed.data.message, modelFor("triage"), {
        signal: request.signal,
      }),
    );
  } catch (error) {
    console.error("Intake failed:", error);
    const body: FailureResponse = {
      error: `${customer.assistant} could not triage this message. Try again, or file it on /requests/new.`,
    };
    return Response.json(body, { status: 502 });
  }

  await track("request_submitted", {
    requestId: created.id,
    team: created.team,
    channel: "api",
  });
  const body: IntakeResponse = { request: created };
  return Response.json(body, { status: 201 });
}
