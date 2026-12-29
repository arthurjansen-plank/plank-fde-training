import { z } from "zod";

import { RequestDraft, WorkRequest } from "@/lib/request-model";

// The contract of /api/requests. Client code validates responses against
// these schemas; the route's tests parse every response through them.

// POST body: the same schema the intake form uses.
export const PostRequest = RequestDraft;
export type PostRequest = z.input<typeof PostRequest>;

// GET: every request, newest first.
export const RequestsResponse = z.object({ requests: z.array(WorkRequest) });
export type RequestsResponse = z.infer<typeof RequestsResponse>;

// POST: the request just created.
export const RequestResponse = z.object({ request: WorkRequest });
export type RequestResponse = z.infer<typeof RequestResponse>;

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
