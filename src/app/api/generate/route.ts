import type { NextRequest } from "next/server";

import { config } from "@/lib/config";
import { streamPage } from "@/lib/generate";
import { readJsonBody, tooLarge } from "@/lib/request-body";
import { withTrace } from "@/lib/tracing";
import { visitorId } from "@/lib/visitor";
import { requestSummary } from "@/lib/requests";
import { chatRetryAfter } from "@/lib/web-chat";

import {
  type ErrorResponse,
  PostRequest,
  RATE_LIMITED,
  type RateLimitResponse,
} from "./types";

// /api/generate: a page built from the catalog (src/lib/catalog.ts) and the
// live request numbers, streamed as json-render JSON patches in plain text.
// src/lib/generate.ts holds the prompt and the model call.

// A long page can take most of a minute to stream.
export const maxDuration = 60;

function badRequest(issues: ErrorResponse["issues"]): Response {
  const body: ErrorResponse = { error: "Invalid request", issues };
  return Response.json(body, { status: 400 });
}

function tooManyRequests(retryAfter: number): Response {
  const body: RateLimitResponse = { error: RATE_LIMITED, retryAfter };
  return Response.json(body, {
    status: 429,
    headers: { "Retry-After": String(retryAfter) },
  });
}

// POST /api/generate: stream the page; 400 for a bad body, 413 for a body too
// big, 429 when this visitor asked too often (the web chat's limit).
export async function POST(request: NextRequest): Promise<Response> {
  const retryAfter = chatRetryAfter({
    visitor: await visitorId(request),
    ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
  });
  if (retryAfter !== undefined) return tooManyRequests(retryAfter);

  const json = await readJsonBody(request, config.generate.maxBodyBytes);
  if (json === undefined) return tooLarge(config.generate.maxBodyBytes);
  const parsed = PostRequest.safeParse(json);
  if (!parsed.success) return badRequest(parsed.error.issues);

  const summary = await requestSummary();
  return withTrace({ tenant: "api", name: "page" }, () =>
    streamPage({
      prompt: parsed.data.prompt,
      currentSpec: parsed.data.currentSpec?.root
        ? parsed.data.currentSpec
        : undefined,
      summary,
      signal: request.signal,
    }),
  );
}
