import { z } from "zod";

// The contract of /api/chat. The body is what useChat sends: the
// conversation's id and every message so far. The messages are checked again
// against the tools (safeValidateUIMessages) before the model sees them.

export const PostRequest = z.object({
  id: z.string().min(1),
  messages: z.array(z.unknown()).min(1),
});
export type PostRequest = z.infer<typeof PostRequest>;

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
