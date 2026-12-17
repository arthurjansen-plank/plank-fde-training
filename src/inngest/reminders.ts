import { cron } from "inngest";

import { inngest } from "@/inngest/client";
import { remindersRequested } from "@/inngest/events";
import { INBOX_PAGE, waitingSince } from "@/lib/inbox";
import { notify } from "@/lib/notify";
import { openSince } from "@/lib/requests";

// The morning reminders, at 9:00 UTC, or now when someone asks on the inbox
// page: the reviewers hear about each review that has waited over a day, and
// a team about each request still open after a week.
//
//   find-waiting ─▶ remind-<id>, one per review
//   find-stale ───▶ check-in-<id>, one per request
//
// One step per message: when one fails, only that one is sent again. The
// run's id is in each message's key, so a step that runs twice sends once,
// and the next run reminds again.

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export const reminders = inngest.createFunction(
  {
    id: "reminders",
    retries: 3,
    triggers: [cron("0 9 * * *"), remindersRequested],
  },
  async ({ step, runId }) => {
    const [waiting, stale] = await Promise.all([
      step.run("find-waiting", async () =>
        (await waitingSince(24)).map(({ id, name, updatedAt }) => ({
          id,
          name,
          hours: Math.floor((Date.now() - updatedAt.getTime()) / HOUR),
        })),
      ),
      step.run("find-stale", async () =>
        (await openSince(7)).map(({ id, title, team, createdAt }) => ({
          id,
          title,
          team,
          days: Math.floor((Date.now() - Date.parse(createdAt)) / DAY),
        })),
      ),
    ]);

    await Promise.all([
      ...waiting.map(({ id, name, hours }) =>
        step.run(`remind-${id}`, async () => {
          await notify(
            "reviewers",
            `Reminder: ${name} has waited ${hours} hours for a review.`,
            INBOX_PAGE,
            `${runId}:remind:${id}`,
          );
        }),
      ),
      ...stale.map(({ id, title, team, days }) =>
        step.run(`check-in-${id}`, async () => {
          await notify(
            team,
            `Still open after ${days} days: ${title}`,
            `/requests/${id}`,
            `${runId}:check-in:${id}`,
          );
        }),
      ),
    ]);

    return { reminded: waiting.length, checkedIn: stale.length };
  },
);
