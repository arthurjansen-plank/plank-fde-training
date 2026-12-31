import { cron } from "inngest";

import { inngest } from "@/inngest/client";
import { retentionRequested } from "@/inngest/events";
import { config } from "@/lib/config";
import { query } from "@/lib/db";

// Deletes what is past its window every night, or now on retention/requested.
// The windows are config.settings.retention (content/defaults.json, which a
// customer's settings may only shorten). Each delete is a step of its own, and
// each is safe to run again: what is gone isn't counted twice.

const before = (days: number) =>
  new Date(Date.now() - days * 86_400_000).toISOString();

export const retention = inngest.createFunction(
  {
    id: "retention",
    retries: 3,
    triggers: [cron("30 3 * * *"), retentionRequested],
  },
  async ({ step }) => {
    const { tracesDays, measurementsDays, documentBytesDays } =
      config.settings.retention;

    const traces = await step.run("delete-traces", async () => {
      const rows = await query(
        "DELETE FROM traces WHERE at < $1 RETURNING seq",
        [before(tracesDays)],
      );
      return rows.length;
    });
    const measurements = await step.run("delete-measurements", async () => {
      const rows = await query(
        "DELETE FROM ticket_events WHERE at < $1 RETURNING id",
        [before(measurementsDays)],
      );
      return rows.length;
    });
    const sessions = await step.run("delete-sessions", async () => {
      const rows = await query(
        "DELETE FROM sessions WHERE expires_at < $1 RETURNING hash",
        [before(0)],
      );
      return rows.length;
    });
    // A run has ended on these statuses (src/lib/inbox.ts). The row and what
    // was read from the document stay; only the file goes.
    const documents = await step.run("empty-documents", async () => {
      const rows = await query(
        `UPDATE inbox SET bytes = '\\x'::bytea
         WHERE status IN ('stored', 'rejected', 'expired', 'failed')
           AND updated_at < $1 AND length(bytes) > 0
         RETURNING id`,
        [before(documentBytesDays)],
      );
      return rows.length;
    });

    return { traces, measurements, sessions, documents };
  },
);
