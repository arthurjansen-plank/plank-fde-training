import { serve } from "inngest/next";

import { inngest } from "@/inngest/client";

// /api/inngest: where the engine (the dev server, or Inngest Cloud) learns the
// app's durable functions (GET, PUT) and calls them to run each step (POST).
// A function not listed here never runs. On a deploy every call must be
// signed with INNGEST_SIGNING_KEY; without the key, every call is refused.
export const { GET, POST, PUT } = serve({ client: inngest, functions: [] });
