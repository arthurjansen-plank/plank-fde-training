import { NonRetriableError } from "inngest";
import type { z } from "zod";

import { inngest } from "@/inngest/client";
import { documentReceived, documentReviewed } from "@/inngest/events";
import { schemas } from "@/lib/document-model";
import { type ReadDocument, saveDocument, toRequest } from "@/lib/documents";
import { classify, extract } from "@/lib/extract";
import { fileOf, getItem, INBOX_PAGE, updateItem } from "@/lib/inbox";
import { notify } from "@/lib/notify";
import { createRequest } from "@/lib/requests";
import { applyRules } from "@/lib/rules";
import { withTrace } from "@/lib/tracing";
import { modelFor } from "@/lib/routing";

// Day 17's document pipeline as a durable workflow. Each step's result is
// saved by Inngest, so after a crash, a deploy or a 3-day wait the run goes
// on from the step it was on; each step also writes its outcome to the
// document's inbox row (src/lib/inbox.ts).
//
//   classify ─▶ extract ─┬─ all sure ───────────────────────────▶ file ─▶ attach ─▶ notify
//                        └─ doubtful ─▶ ask-for-review ─▶ review ─┤ approve (with corrections)
//                                                                 ├─ reject ─▶ reject
//                                                                 └─ 3 days ─▶ expire
//
// An invoice the rules flag (content/rules.rules) is doubtful too: its total is
// checked by the flag's recipient, not by "reviewers".
//
// A step can run again when its result wasn't recorded, so every write is
// safe to repeat: the request and its record take the inbox row's id (a
// second insert returns the first), and each message has a key.

// After the last retry: the row says it failed, and why (cut short: it is
// shown on a page). A document already filed stays filed: only a later step,
// the message, failed.
export async function markFailed(id: string, error: Error): Promise<void> {
  const item = await getItem(id);
  if (!item || item.status === "stored") return;
  await updateItem(id, {
    status: "failed",
    error: error.message.slice(0, 500),
  });
}

export const documentApproval = inngest.createFunction(
  {
    id: "document-approval",
    retries: 3,
    triggers: [documentReceived],
    onFailure: ({ event, error }) =>
      markFailed(
        documentReceived.schema.parse(event.data.event.data).id,
        error,
      ),
  },
  async ({ event, step }) => {
    const { id } = event.data;

    // One run per document: an event delivered twice, or sent again for a
    // document that has moved on, finds the row past "received" and stops.
    // The check is inside the step, so the run's own later steps don't
    // trip over it.
    const kind = await step.run("classify", async () => {
      if ((await getItem(id))?.status !== "received") return null;
      const file = await fileOf(id);
      const kind = await withTrace(
        { caller: "workflow", name: "classify" },
        () => classify(file, modelFor("triage")),
      );
      await updateItem(id, { kind });
      return kind;
    });
    if (!kind) return { status: "skipped" as const };

    const read = await step.run("extract", async () => {
      const schema: z.ZodObject = schemas[kind];
      const file = await fileOf(id);
      const { data, confidence, review } = await withTrace(
        { caller: "workflow", name: "extract" },
        () => extract(file, schema, modelFor("extract")),
      );
      // A flag from the rules puts the total in doubt, however sure the model
      // is, and names who is asked. It is not stored on the record.
      let flag: string | undefined;
      if (kind === "invoice") {
        const { record } = applyRules("invoice", data);
        if (typeof record.flag === "string") flag = record.flag;
      }
      if (flag && !review.includes("total")) review.push("total");
      await updateItem(id, {
        status: "extracted",
        record: data,
        confidence,
        review,
      });
      return { data, confidence, review, flag };
    });

    let record = read.data;
    // The fields a person still has to check: none once one has approved.
    let review = read.review;
    if (review.length > 0) {
      // The wait starts with the request for a review, not after it: a
      // reviewer who answers at once is never missed.
      const [, answer] = await Promise.all([
        step.run("ask-for-review", async () => {
          const item = await updateItem(id, { status: "awaiting_review" });
          const why = read.flag ? ": the total is over the threshold" : "";
          await notify(
            read.flag ?? "reviewers",
            `Check ${review.join(", ")} on ${item.name}${why}.`,
            INBOX_PAGE,
            `${id}:review`,
          );
        }),
        step.waitForEvent("review", {
          event: documentReviewed,
          match: "data.id",
          timeout: "3d",
        }),
      ]);
      if (!answer) {
        await step.run("expire", () => updateItem(id, { status: "expired" }));
        return { status: "expired" as const };
      }
      if (answer.data.decision === "reject") {
        await step.run("reject", () => updateItem(id, { status: "rejected" }));
        return { status: "rejected" as const };
      }
      // A reviewer corrects the fields in doubt, whole, and only those.
      const corrected = answer.data.corrected;
      const outside = Object.keys(corrected).filter((f) => !review.includes(f));
      if (outside.length > 0) {
        throw new NonRetriableError(
          `The review corrected ${outside.join(", ")}, which weren't in doubt.`,
        );
      }
      record = { ...record, ...corrected };
      review = [];
    }

    const requestId = await step.run("file", async () => {
      // The corrections are a person's input: they must still fit the kind's
      // schema, and retrying a misfit won't help.
      const checked = schemas[kind].safeParse(record);
      if (!checked.success) {
        throw new NonRetriableError(
          `The corrected record doesn't fit a ${kind}: ${checked.error.message}`,
        );
      }
      const read = { kind, data: checked.data } as ReadDocument;
      const request = await createRequest(toRequest(read), id);
      await updateItem(id, { requestId: request.id, record: checked.data });
      return request.id;
    });

    const item = await step.run("attach", async () => {
      const item = await getItem(id);
      if (!item) throw new NonRetriableError(`No inbox item ${id}.`);
      await saveDocument(
        requestId,
        {
          kind,
          name: item.name,
          data: item.record ?? record,
          confidence: read.confidence,
          review,
        },
        id,
      );
      await updateItem(id, { status: "stored" });
      return { name: item.name, uploader: item.uploader };
    });

    await step.run("notify", () =>
      notify(
        item.uploader,
        `${item.name} was filed as a request.`,
        `/requests/${requestId}`,
        `${id}:filed`,
      ),
    );

    return { status: "stored" as const, requestId };
  },
);
