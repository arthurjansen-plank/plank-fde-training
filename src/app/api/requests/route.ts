import type { NextRequest } from "next/server";

import { createRequest, listRequests } from "@/lib/requests";

import {
  type ErrorResponse,
  PostRequest,
  type RequestResponse,
  type RequestsResponse,
} from "./types";

// /api/requests: list work requests, or file a new one.
// The handlers only validate and answer; src/lib/requests.ts holds the logic.

function badRequest(issues: ErrorResponse["issues"]): Response {
  const body: ErrorResponse = { error: "Invalid request", issues };
  return Response.json(body, { status: 400 });
}

// GET /api/requests: every request, newest first.
// listRequests awaits io(), so this runs on each request, not at build time.
export async function GET(): Promise<Response> {
  const body: RequestsResponse = { requests: await listRequests() };
  return Response.json(body, {
    headers: { "Cache-Control": "no-store" },
  });
}

// POST /api/requests: file a request. 201 with it, or 400 with the issues.
export async function POST(request: NextRequest): Promise<Response> {
  const json: unknown = await request.json().catch(() => null);
  const parsed = PostRequest.safeParse(json);
  if (!parsed.success) return badRequest(parsed.error.issues);

  const body: RequestResponse = {
    request: await createRequest(parsed.data),
  };
  return Response.json(body, { status: 201 });
}
