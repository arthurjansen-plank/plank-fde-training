import { NonRetriableError } from "inngest";
import type { z } from "zod";

import { inngest } from "@/inngest/client";
import { documentReceived, documentReviewed } from "@/inngest/events";
import { schemas } from "@/lib/document-model";
import { type ReadDocument, saveDocument, toRequest } from "@/lib/documents";
import { classify, extract } from "@/lib/extract";
import { fileOf, getItem, updateItem } from "@/lib/inbox";
import { notify } from "@/lib/notify";
import { createRequest } from "@/lib/requests";
import { chatModel } from "@/lib/web-chat";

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
// A step can run again when its result wasn't recorded, so a write that must
// not repeat (the request, the record) is a step of its own that checks the
// row first.

// Where a document's progress shows (the inbox page, WB-80).
const INBOX = "/admin/inbox";

export const documentApproval = inngest.createFunction(
  {
    id: "document-approval",
    retries: 3,
    triggers: [documentReceived],
    // After the last retry: the row says it failed, and why.
    onFailure: async ({ event, error }) => {
      const id = documentReceived.schema.parse(event.data.event.data).id;
      await updateItem(id, { status: "failed", error: error.message });
    },
  },
  async ({ event, step }) => {
    const { id } = event.data;

    const kind = await step.run("classify", async () => {
      const kind = await classify(await fileOf(id), chatModel("small"));
      await updateItem(id, { kind });
      return kind;
    });

    const read = await step.run("extract", async () => {
      const schema: z.ZodObject = schemas[kind];
      const { data, confidence, review } = await extract(
        await fileOf(id),
        schema,
        chatModel("small"),
      );
      await updateItem(id, {
        status: "extracted",
        record: data,
        confidence,
        review,
      });
      return { data, confidence, review };
    });

    let record = read.data;
    // The fields a person still has to check: none once one has approved.
    let review = read.review;
    if (review.length > 0) {
      await step.run("ask-for-review", async () => {
        const item = await updateItem(id, { status: "awaiting_review" });
        await notify(
          "reviewers",
          `Check ${review.join(", ")} on ${item.name}.`,
          INBOX,
        );
      });

      const answer = await step.waitForEvent("review", {
        event: documentReviewed,
        match: "data.id",
        timeout: "3d",
      });
      if (!answer) {
        await step.run("expire", () => updateItem(id, { status: "expired" }));
        return { status: "expired" as const };
      }
      if (answer.data.decision === "reject") {
        await step.run("reject", () => updateItem(id, { status: "rejected" }));
        return { status: "rejected" as const };
      }
      record = { ...record, ...answer.data.corrected };
      review = [];
    }

    const requestId = await step.run("file", async () => {
      const item = await getItem(id);
      if (item?.requestId) return item.requestId;
      // The corrections are a person's input: they must still fit the kind's
      // schema, and retrying a misfit won't help.
      const checked = schemas[kind].safeParse(record);
      if (!checked.success) {
        throw new NonRetriableError(
          `The corrected record doesn't fit a ${kind}: ${checked.error.message}`,
        );
      }
      const read = { kind, data: checked.data } as ReadDocument;
      const request = await createRequest(toRequest(read));
      await updateItem(id, { requestId: request.id, record: checked.data });
      return request.id;
    });

    await step.run("attach", async () => {
      const item = await getItem(id);
      if (!item || item.status === "stored") return;
      await saveDocument(requestId, {
        kind,
        name: item.name,
        data: item.record ?? record,
        confidence: read.confidence,
        review,
      });
      await updateItem(id, { status: "stored" });
    });

    await step.run("notify", async () => {
      const item = await getItem(id);
      if (!item) return;
      await notify(
        item.uploader,
        `${item.name} was filed as a request.`,
        `/requests/${requestId}`,
      );
    });

    return { status: "stored" as const, requestId };
  },
);
