import { z } from "zod";

// The contract of /api/github-webhook: a signed GitHub delivery in, the copy of
// the ticket it changed out.

// What is read of an `issues` delivery. `issue` is checked by fromIssue.
export const PostRequest = z.object({
  action: z.string(),
  issue: z.record(z.string(), z.unknown()),
  repository: z.object({ full_name: z.string() }),
});
export type PostRequest = z.infer<typeof PostRequest>;

// 200: the ticket the copy stored or removed.
export const GithubWebhookResponse = z.object({ id: z.string() });
export type GithubWebhookResponse = z.infer<typeof GithubWebhookResponse>;

// 400: what was wrong with a signed body. 401: an unsigned one, without issues.
// 413: a body too large to read.
export const ErrorResponse = z.object({
  error: z.string(),
  issues: z
    .array(
      z.looseObject({
        message: z.string(),
        path: z.array(z.union([z.string(), z.number()])),
      }),
    )
    .min(1)
    .optional(),
});
export type ErrorResponse = { error: string; issues?: z.ZodError["issues"] };
