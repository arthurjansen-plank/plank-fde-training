import { z } from "zod";

import { WorkRequest } from "@/lib/request-model";
import { MAX_QUESTIONS } from "@/lib/voice";

// The contract of /api/voice: the call so far in, WorkBot's next line out.

// One spoken turn is a few sentences; the whole call fits in a few KB.
export const MAX_TURN_CHARS = 1_000;
// The caller's first words, 2 questions and 2 answers, with room to spare.
export const MAX_TURNS = 2 * MAX_QUESTIONS + 4;
export const MAX_BODY_BYTES = 32_000;

export const Turn = z.object({
  who: z.enum(["caller", "workbot"]),
  text: z.string().trim().min(1).max(MAX_TURN_CHARS),
});

export const PostRequest = z.object({
  turns: z
    .array(Turn)
    .min(1)
    .max(MAX_TURNS)
    // A real call alternates, the caller first and last: caller, WorkBot,
    // caller… A client can't slip in WorkBot turns it made up to skip the
    // questions (voiceTurn counts them).
    .refine(
      (turns) =>
        turns.length % 2 === 1 &&
        turns.every((t, i) => t.who === (i % 2 === 0 ? "caller" : "workbot")),
      {
        message: "Turns must alternate, starting and ending with the caller's.",
      },
    ),
});
export type PostRequest = z.infer<typeof PostRequest>;

// 200: WorkBot's next line; done with the filed request at the end.
export const VoiceResponse = z.object({
  say: z.string(),
  done: z.boolean(),
  request: WorkRequest.optional(),
});
export type VoiceResponse = z.infer<typeof VoiceResponse>;

// 429: too many requests from this visitor; shared with the other AI routes.
export const RateLimitResponse = z.object({
  error: z.string(),
  retryAfter: z.number().int().positive(),
});
export type RateLimitResponse = z.infer<typeof RateLimitResponse>;

// 502: the model could not answer; nothing was filed.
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
