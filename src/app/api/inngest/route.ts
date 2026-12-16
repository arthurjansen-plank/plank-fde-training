import { serve } from "inngest/next";

import { inngest } from "@/inngest/client";

// /api/inngest: where the engine (the dev server, or Inngest Cloud) learns the
// app's durable functions (GET, PUT) and calls them to run each step (POST).
// A function not listed here never runs. Inngest checks the signing key on
// every call in production; in dev mode there is none.
export const { GET, POST, PUT } = serve({ client: inngest, functions: [] });
