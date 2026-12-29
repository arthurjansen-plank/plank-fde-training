import type { NextRequest } from "next/server";
import type { z } from "zod";

import { track } from "@/lib/analytics";
import {
  fileSource,
  ingest,
  INGEST_SECONDS,
  isTimeout,
  MAX_FILE_BYTES,
} from "@/lib/documents";
import { ExtractionError, type Source } from "@/lib/extract";
import { readJsonBody, tooLarge } from "@/lib/request-body";
import { withTrace } from "@/lib/tracing";
import { visitorId } from "@/lib/visitor";
import { WebError } from "@/lib/web";
import { modelFor } from "@/lib/routing";
import { chatRetryAfter } from "@/lib/web-chat";
import { customer } from "@/lib/customer";

import {
  type DocumentResponse,
  type ErrorResponse,
  type FailureResponse,
  MAX_BODY_BYTES,
  PostRequest,
  type RateLimitResponse,
} from "./types";

// /api/documents: files a request from a document. src/lib/documents.ts
// holds the logic: classify, extract with the kind's schema, file it for the
// right team, keep the record on the request.

// Two model calls on a PDF, and up to 2 retries: well under 2 minutes.
export const maxDuration = 120;

function badRequest(issues: ErrorResponse["issues"]): Response {
  const body: ErrorResponse = { error: "Invalid request", issues };
  return Response.json(body, { status: 400 });
}

const issue = (path: string, message: string): z.core.$ZodIssue => ({
  code: "custom",
  path: [path],
  message,
  input: undefined,
});

function tooManyRequests(retryAfter: number): Response {
  const body: RateLimitResponse = { error: "Too many requests", retryAfter };
  return Response.json(body, {
    status: 429,
    headers: { "Retry-After": String(retryAfter) },
  });
}

// The document in the body, a name for it, or the 400/413 answer.
async function readSource(
  request: NextRequest,
): Promise<{ source: Source; name: string } | Response> {
  const type = request.headers.get("content-type") ?? "";
  if (type.startsWith("multipart/form-data")) {
    // Room for the form's boundaries and headers around the file.
    if (
      Number(request.headers.get("content-length") ?? 0) >
      MAX_FILE_BYTES + 64_000
    ) {
      return tooLarge(MAX_FILE_BYTES);
    }
    const form = await request.formData().catch(() => null);
    const file = form?.get("document");
    if (!(file instanceof File)) {
      return badRequest([issue("document", "Send the file under `document`.")]);
    }
    const read = await fileSource(file);
    if ("error" in read) return badRequest([issue("document", read.error)]);
    return { source: read.source, name: file.name };
  }

  const json = await readJsonBody(request, MAX_BODY_BYTES);
  if (json === undefined) return tooLarge(MAX_BODY_BYTES);
  const parsed = PostRequest.safeParse(json);
  if (!parsed.success) return badRequest(parsed.error.issues);
  return "text" in parsed.data
    ? {
        source: { kind: "text", text: parsed.data.text },
        name: parsed.data.name ?? "Pasted text",
      }
    : {
        source: { kind: "url", url: parsed.data.url },
        name: parsed.data.name ?? parsed.data.url,
      };
}

// POST /api/documents: 201 with the request and the record; 400 for bad
// input or a page that can't be read (a private address, a 404), 413 for a
// body too big, 429 when this visitor or IP asked too often (the web chat's
// limit, since each document is 2 model calls or more), 502 when the model's
// record never fit, 504 when it took longer than INGEST_SECONDS.
export async function POST(request: NextRequest): Promise<Response> {
  const retryAfter = chatRetryAfter({
    visitor: await visitorId(request),
    ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
  });
  if (retryAfter !== undefined) return tooManyRequests(retryAfter);

  const read = await readSource(request);
  if (read instanceof Response) return read;

  let ingested;
  try {
    ingested = await withTrace({ tenant: "api", name: "document" }, () =>
      ingest(read.source, read.name, modelFor("extract"), {
        // The caller hanging up, or the deadline under maxDuration.
        signal: AbortSignal.any([
          request.signal,
          AbortSignal.timeout(INGEST_SECONDS * 1000),
        ]),
      }),
    );
  } catch (error) {
    if (error instanceof WebError) {
      return badRequest([issue("url", error.message)]);
    }
    if (isTimeout(error)) {
      const body: FailureResponse = {
        error: "Reading the document took too long. Try a smaller file.",
      };
      return Response.json(body, { status: 504 });
    }
    if (!(error instanceof ExtractionError)) throw error;
    console.error("Document extraction failed:", error);
    const body: FailureResponse = {
      error: `${customer.assistant} could not read the document. Try a clearer copy.`,
    };
    return Response.json(body, { status: 502 });
  }

  await track("request_submitted", {
    requestId: ingested.request.id,
    team: ingested.request.team,
    channel: "document",
  });
  const body: DocumentResponse = ingested;
  return Response.json(body, { status: 201 });
}
