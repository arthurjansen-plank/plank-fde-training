import { createHmac, timingSafeEqual } from "node:crypto";

import { z } from "zod";

import { env } from "@/lib/env";
import { deleteTickets, logLag, upsertTickets } from "@/lib/tickets";
import { fromIssue } from "@/lib/unified";

import {
  type ErrorResponse,
  type GithubWebhookResponse,
  PostRequest,
} from "./types";

// /api/github-webhook: GitHub says an issue changed, and the copy follows at
// once. The pull and the nightly reconcile cover a delivery that never arrives.

function badRequest(issues: z.ZodError["issues"]): Response {
  const body: ErrorResponse = { error: "Invalid request", issues };
  return Response.json(body, { status: 400 });
}

function unauthorized(): Response {
  const body: ErrorResponse = { error: "Unauthorized" };
  return Response.json(body, { status: 401 });
}

const ignored = () => new Response(null, { status: 204 });

// True when GitHub signed this body with our secret. No secret, no delivery.
function signed(body: string, signature: string | null): boolean {
  const secret = env.githubWebhookSecret;
  if (!secret || !signature) return false;
  const expected = Buffer.from(
    `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`,
  );
  const given = Buffer.from(signature);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

// POST /api/github-webhook: 200 when the copy changed; 204 for another event or
// repository; 400 for a body that isn't an issues payload; 401 for a delivery
// GitHub didn't sign.
export async function POST(request: Request): Promise<Response> {
  const text = await request.text();
  if (!signed(text, request.headers.get("x-hub-signature-256"))) {
    return unauthorized();
  }
  if (request.headers.get("x-github-event") !== "issues") return ignored();

  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {
    // Left null, so it fails the schema.
  }
  const parsed = PostRequest.safeParse(json);
  if (!parsed.success) return badRequest(parsed.error.issues);

  const { action, issue, repository } = parsed.data;
  // The name as configured: it is the source the pull stores tickets under.
  const source = env.githubRepo;
  if (!source || repository.full_name.toLowerCase() !== source.toLowerCase()) {
    return ignored();
  }

  let ticket;
  try {
    ticket = fromIssue(source, issue);
  } catch (error) {
    if (!(error instanceof z.ZodError)) throw error;
    return badRequest(error.issues);
  }

  if (action === "deleted") {
    await deleteTickets([ticket.id]);
  } else {
    await upsertTickets([ticket]);
    await logLag("webhook", [ticket]);
  }
  const body: GithubWebhookResponse = { id: ticket.id };
  return Response.json(body);
}
