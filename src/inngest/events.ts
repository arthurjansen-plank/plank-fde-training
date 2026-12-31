import { eventType } from "inngest";
import { z } from "zod";

// The events WorkBot's workflows start on or wait for. Each schema checks the
// data when an event is sent and when a function receives it, so a malformed
// event fails at the boundary. Data is ids and decisions, never a file: an
// event is small, and the document's bytes stay in the database.

// A document arrived in the inbox (its row's id); the approval workflow
// starts on it.
export const documentReceived = eventType("document/received", {
  schema: z.object({ id: z.uuid() }),
});

// A reviewer's answer to a document that waited: approve it, with any
// corrected fields merged over what was read, or reject it. The waiting run
// matches it on data.id.
export const documentReviewed = eventType("document/reviewed", {
  schema: z.discriminatedUnion("decision", [
    z.object({
      id: z.uuid(),
      decision: z.literal("approve"),
      // The fields the reviewer fixed, by name ({} when none). No default:
      // Inngest needs a schema's input and output to be the same type.
      corrected: z.record(z.string(), z.unknown()),
    }),
    z.object({ id: z.uuid(), decision: z.literal("reject") }),
  ]),
});

// Run the reminders now, as the morning schedule does.
export const remindersRequested = eventType("reminders/requested");

// Check the model calls now, as the hourly schedule does.
export const watchRequested = eventType("watch/requested");

// Delete expired data now, as the nightly schedule does.
export const retentionRequested = eventType("retention/requested");

// Pull the tickets now, as the 15-minute schedule does.
export const ticketsSyncRequested = eventType("tickets/sync-requested");

// Reconcile the tickets now, as the nightly schedule does.
export const ticketsReconcileRequested = eventType(
  "tickets/reconcile-requested",
);
