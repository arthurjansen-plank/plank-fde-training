import { z } from "zod";

import { MAX_MESSAGE_CHARS, MIN_MESSAGE_CHARS } from "@/lib/intake";
import { WorkRequest } from "@/lib/request-model";

// The contract of /api/intake: a message in, the request it became out.

// A message of 10,000 characters is at most ~40 KB of UTF-8, plus the JSON.
export const MAX_BODY_BYTES = 64_000;

export const PostRequest = z.object({
  message: z.string().trim().min(MIN_MESSAGE_CHARS).max(MAX_MESSAGE_CHARS),
});
export type PostRequest = z.infer<typeof PostRequest>;

// 201: the request the message became.
export const IntakeResponse = z.object({ request: WorkRequest });
export type IntakeResponse = z.infer<typeof IntakeResponse>;

// 429: too many requests from this visitor; shared with the other AI routes.
export const RateLimitResponse = z.object({
  error: z.string(),
  retryAfter: z.number().int().positive(),
});
export type RateLimitResponse = z.infer<typeof RateLimitResponse>;

// 502: the model could not triage the message; nothing was filed.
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
