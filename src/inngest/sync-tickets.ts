import { cron } from "inngest";

import { inngest } from "@/inngest/client";
import { ticketsSyncRequested } from "@/inngest/events";
import { githubConnect, githubEnabled, githubRepo } from "@/lib/github";
import { withMcp } from "@/lib/mcp";
import { pullTickets } from "@/lib/tickets";

// Pulls the repository's issues into the tickets table every 15 minutes, or
// now on tickets/sync-requested. A failed pull (an expired token, GitHub
// down) is retried by Inngest; searches keep reading the last copy.
export const syncTickets = inngest.createFunction(
  {
    id: "sync-tickets",
    retries: 3,
    triggers: [cron("*/15 * * * *"), ticketsSyncRequested],
  },
  async ({ step }) => {
    if (!githubEnabled()) return { skipped: true };
    const pulled = await step.run("pull", () =>
      withMcp(githubConnect, (mcp) => pullTickets(mcp, githubRepo())),
    );
    return { pulled };
  },
);
