import { cron } from "inngest";

import { inngest } from "@/inngest/client";
import { watchRequested } from "@/inngest/events";
import { config } from "@/lib/config";
import { notify } from "@/lib/notify";
import { traceSummary } from "@/lib/tracing";

// Watches the model calls every hour, or now on watch/requested, and tells
// "ops" in the outbox when too many fail or the day costs too much:
//
//   measure ─┬─▶ alert-failures   over 10% of the last hour's calls failed
//            └─▶ alert-spend      the last 24 hours passed the limit
//
// The numbers are the ones /admin/traces shows, where each alert points.

// Fewer calls than this say little: 1 failure in 3 isn't an outage.
export const MIN_CALLS = 10;
export const MAX_FAILED_SHARE = 0.1;

const TRACES_PAGE = "/admin/traces";

export const watch = inngest.createFunction(
  {
    id: "watch",
    retries: 3,
    triggers: [cron("0 * * * *"), watchRequested],
  },
  async ({ step, runId }) => {
    const { calls, errors, dollars, day } = await step.run(
      "measure",
      async () => {
        const [hour, last24] = await Promise.all([
          traceSummary(1),
          traceSummary(24),
        ]);
        return {
          calls: hour.totals.calls,
          errors: hour.totals.errors,
          dollars: last24.totals.dollars,
          day: new Date().toISOString().slice(0, 10),
        };
      },
    );
    const limit = config.alerts.dailyDollars;
    const failing = calls >= MIN_CALLS && errors / calls > MAX_FAILED_SHARE;
    const spending = dollars > limit;

    await Promise.all([
      failing &&
        step.run("alert-failures", async () => {
          await notify(
            "ops",
            `${errors} of ${calls} model calls failed in the last hour (${Math.round((errors / calls) * 100)}%).`,
            TRACES_PAGE,
            `${runId}:failures`,
          );
        }),
      spending &&
        step.run("alert-spend", async () => {
          await notify(
            "ops",
            `Model calls cost $${dollars.toFixed(2)} in the last 24 hours, over the limit of $${limit.toFixed(2)}.`,
            TRACES_PAGE,
            // Once a day: the spend stays over the limit for hours.
            `watch:spend:${day}`,
          );
        }),
    ]);

    return { calls, errors, dollars, failing, spending };
  },
);
