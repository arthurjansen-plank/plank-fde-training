import { z } from "zod";

import { StoredDocument } from "@/lib/documents";
import { WorkRequest } from "@/lib/request-model";

// The contract of /api/documents: a document in (a JSON text or URL, or a
// form-data file under `document`), the request it was filed as out.

export const MAX_TEXT_CHARS = 40_000;
// A JSON body holds a text or a URL; a file goes as form data.
export const MAX_BODY_BYTES = 64_000;

export const PostRequest = z.union([
  z.strictObject({
    text: z.string().trim().min(1).max(MAX_TEXT_CHARS),
    name: z.string().trim().min(1).max(200).optional(),
  }),
  z.strictObject({
    url: z.url({ protocol: /^https?$/, hostname: z.regexes.domain }),
    name: z.string().trim().min(1).max(200).optional(),
  }),
]);
export type PostRequest = z.infer<typeof PostRequest>;

// 201: the request the document became, and the record read from it.
export const DocumentResponse = z.object({
  request: WorkRequest,
  document: StoredDocument.extend({ createdAt: z.coerce.date() }),
});
export type DocumentResponse = z.infer<typeof DocumentResponse>;

// 429: too many requests from this visitor; shared with the other AI routes.
export const RateLimitResponse = z.object({
  error: z.string(),
  retryAfter: z.number().int().positive(),
});
export type RateLimitResponse = z.infer<typeof RateLimitResponse>;

// 502: the model's record never fit its schema; nothing was filed.
export const FailureResponse = z.object({ error: z.string() });
export type FailureResponse = z.infer<typeof FailureResponse>;

// 400: what was wrong with the input.
export const ErrorResponse = z.object({
  error: z.string(),
  issues: z
    .array(
      z.looseObject({
        message: z.string(),
        path: z.array(z.union([z.string(), z.number()])),
      }),
    )
    .min(1),
});
export type ErrorResponse = { error: string; issues: z.ZodError["issues"] };
