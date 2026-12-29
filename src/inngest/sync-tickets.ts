import { cron } from "inngest";

import { inngest } from "@/inngest/client";
import {
  ticketsReconcileRequested,
  ticketsSyncRequested,
} from "@/inngest/events";
import { githubConnect, githubEnabled, githubRepo } from "@/lib/github";
import { withMcp } from "@/lib/mcp";
import { pullTickets, reconcileTickets } from "@/lib/tickets";

const NIGHTLY = "0 3 * * *";
// Every 15 minutes, except 3:00, when the reconciliation runs instead.
const PULLS = "*/15 0-2,4-23 * * *";
const PULLS_AT_3 = "15,30,45 3 * * *";

// Pulls the repository's issues into the tickets table every 15 minutes, or
// now on tickets/sync-requested. At 3:00 UTC, or on
// tickets/reconcile-requested, it reconciles instead: it reads every issue and
// fixes what the pulls missed. A failed run (an expired token, GitHub down) is
// retried by Inngest; searches keep reading the last copy. One run at a time:
// a slow pull and the next one would fetch the same changes. Each is one step.
export const syncTickets = inngest.createFunction(
  {
    id: "sync-tickets",
    retries: 3,
    concurrency: { limit: 1 },
    triggers: [
      cron(PULLS),
      cron(PULLS_AT_3),
      cron(NIGHTLY),
      ticketsSyncRequested,
      ticketsReconcileRequested,
    ],
  },
  async ({ event, step }) => {
    if (!githubEnabled()) return { skipped: true };
    // A cron's event (inngest/scheduled.timer) carries the schedule that fired.
    const nightly =
      event.name === ticketsReconcileRequested.name ||
      (event.data as { cron?: string } | undefined)?.cron === NIGHTLY;
    if (nightly) {
      return step.run("reconcile", () =>
        withMcp(githubConnect, (mcp) => reconcileTickets(mcp, githubRepo())),
      );
    }
    const pulled = await step.run("pull", () =>
      withMcp(githubConnect, (mcp) => pullTickets(mcp, githubRepo())),
    );
    return { pulled };
  },
);
