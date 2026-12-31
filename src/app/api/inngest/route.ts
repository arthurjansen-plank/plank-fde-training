import { serve } from "inngest/next";

import { documentApproval } from "@/inngest/document-approval";
import { inngest } from "@/inngest/client";
import { reminders } from "@/inngest/reminders";
import { retention } from "@/inngest/retention";
import { syncTickets } from "@/inngest/sync-tickets";
import { watch } from "@/inngest/watch";

// /api/inngest: where the engine (the dev server, or Inngest Cloud) learns the
// app's durable functions (GET, PUT) and calls them to run each step (POST).
// A function not listed here never runs. In a production build every call
// must be signed with INNGEST_SIGNING_KEY, syncs included (Inngest Cloud's
// are signed), so no one can make the app register a URL of their choosing;
// without the key, every call is refused.
export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [documentApproval, reminders, retention, syncTickets, watch],
  enableUnauthedSync: false,
});
