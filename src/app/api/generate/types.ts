import { z } from "zod";

import { config } from "@/lib/config";

// The contract of /api/generate. The body is a description of the page and,
// to edit a page, the page on screen: a json-render spec, a root key and a
// flat map of elements, with optional state.

const Element = z.looseObject({
  type: z.string().min(1),
  props: z.record(z.string(), z.unknown()),
  children: z.array(z.string()).optional(),
});

// useUIStream sends { root: "", elements: {} } for a new page: an empty root
// means "no page yet", and the route treats it as no currentSpec. Any other
// root has to name one of the elements.
export const Spec = z
  .object({
    root: z.string(),
    elements: z.record(z.string(), Element),
    state: z.record(z.string(), z.unknown()).optional(),
  })
  .refine(
    ({ root, elements }) => root === "" || Object.hasOwn(elements, root),
    { path: ["root"], message: "root must be a key of elements" },
  );
export type Spec = z.infer<typeof Spec>;

export const PostRequest = z.object({
  prompt: z.string().trim().min(1).max(config.generate.maxPromptChars),
  currentSpec: Spec.optional(),
});
export type PostRequest = z.infer<typeof PostRequest>;

// 429: this visitor asked too often; retry after the seconds given (also in
// the Retry-After header). Shared with /api/chat: one budget per visitor.
// The 429's error: useUIStream shows it as the error's message, and the generator matches it.
export const RATE_LIMITED = "Too many requests";

export const RateLimitResponse = z.object({
  error: z.string(),
  retryAfter: z.number().int().positive(),
});
export type RateLimitResponse = z.infer<typeof RateLimitResponse>;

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
