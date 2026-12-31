import { InngestTestEngine, mockCtx } from "@inngest/test";
import type { LanguageModel } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The model the workflow's real classify and extract steps get: scripted
// per test, never the network.
const model = vi.hoisted(() => ({ current: undefined as unknown }));
vi.mock("@/lib/routing", () => ({
  modelFor: () => model.current as LanguageModel,
}));

import { documentApproval, markFailed } from "@/inngest/document-approval";
import { query } from "@/lib/db";
import { listDocuments } from "@/lib/documents";
import { discard, getItem, receive, updateItem } from "@/lib/inbox";
import { listNotifications } from "@/lib/notify";
import { clearRequests, getRequest, listRequests } from "@/lib/requests";
import { traced } from "@/lib/tracing";
import { ACME_INVOICE, DAMAGED_DELIVERY, scripted } from "@/test/documents";
import { mockAgentModel } from "@/test/mock-model";

// A fresh engine each time: an engine keeps the steps it has mocked. With a
// reply, the "review" wait answers with it (null: 3 days passed with none).
// It is mocked on the step tool itself: a "review" step mock reaches
// inngest 4's event check as an unresolved promise.
const engine = (reply?: object | null) =>
  new InngestTestEngine({
    function: documentApproval,
    ...(reply !== undefined && {
      transformCtx: (raw) => {
        const ctx = mockCtx(raw);
        Object.assign(ctx.step, {
          waitForEvent: vi.fn(
            async () => reply && { name: "document/reviewed", data: reply },
          ),
        });
        return ctx;
      },
    }),
  });

// A document in the inbox, and the event that starts its run.
async function received() {
  const item = await receive({
    name: "invoice-4471.pdf",
    data: new TextEncoder().encode("%PDF-1.4 INVOICE INV-4471 …"),
    uploader: "visitor-1",
  });
  return {
    id: item.id,
    events: [{ name: "document/received", data: { id: item.id } }] as [
      { name: string; data: { id: string } },
    ],
  };
}

// classify and extract by step id: an invoice, sure of everything but the
// fields in `doubtful`.
const read = (doubtful: string[] = []) => [
  { id: "classify", handler: () => "invoice" },
  {
    id: "extract",
    handler: () => ({
      data: ACME_INVOICE,
      confidence: Object.fromEntries(
        Object.keys(ACME_INVOICE).map((field) => [
          field,
          doubtful.includes(field) ? 0.4 : 0.95,
        ]),
      ),
      review: doubtful,
    }),
  },
];

beforeEach(async () => {
  await clearRequests();
  await query("DELETE FROM inbox");
  await query("DELETE FROM notifications");
});

describe("the document approval workflow", () => {
  it("files a confident document and tells the uploader", async () => {
    const { id, events } = await received();
    const { result, ctx } = await engine().execute({ events, steps: read() });

    expect(result).toEqual({
      status: "stored",
      requestId: expect.any(String),
    });
    const { requestId } = result as { requestId: string };
    expect(ctx.step.waitForEvent).not.toHaveBeenCalled();
    expect(await getRequest(requestId)).toMatchObject({
      title: "Pay Acme Supplies Co. invoice INV-4471, USD 1,551.35",
      team: "finance",
    });
    expect(await listDocuments(requestId)).toMatchObject([
      { kind: "invoice", name: "invoice-4471.pdf", review: [] },
    ]);
    expect(await getItem(id)).toMatchObject({ status: "stored", requestId });
    expect(await listNotifications()).toMatchObject([
      { recipient: "visitor-1", link: `/requests/${requestId}` },
    ]);
  });

  it("waits for a reviewer on a doubtful field, then files the corrections", async () => {
    const { id, events } = await received();
    // The run pauses at the review step.
    const paused = await engine().executeStep("review", {
      events,
      steps: read(["tax"]),
    });
    expect(paused.ctx.step.waitForEvent).toHaveBeenCalledWith(
      "review",
      expect.objectContaining({ match: "data.id", timeout: "3d" }),
    );
    expect(await getItem(id)).toMatchObject({ status: "awaiting_review" });
    expect(await listNotifications()).toMatchObject([
      {
        recipient: "reviewers",
        message: "Check tax on invoice-4471.pdf.",
        link: "/admin/inbox",
      },
    ]);
    expect(await listRequests()).toEqual([]);

    // The reviewer approves, correcting the tax.
    const { result } = await engine({
      id,
      decision: "approve",
      corrected: { tax: 151.35 },
    }).execute({
      events,
      steps: [...read(["tax"]), { id: "ask-for-review", handler: () => null }],
    });
    const { requestId } = result as { requestId: string };
    const [document] = await listDocuments(requestId);
    expect(document.data).toMatchObject({ tax: 151.35 });
    // A person checked it: nothing is left to check.
    expect(document.review).toEqual([]);
    expect(await getItem(id)).toMatchObject({ status: "stored", requestId });
  });

  it("ends without a request when the reviewer rejects or never answers", async () => {
    for (const [reply, status] of [
      [{ decision: "reject" }, "rejected"],
      [null, "expired"],
    ] as const) {
      const { id, events } = await received();
      const { result } = await engine(reply && { id, ...reply }).execute({
        events,
        steps: read(["tax"]),
      });
      expect(result).toEqual({ status });
      expect(await getItem(id)).toMatchObject({ status, requestId: null });
    }
    expect(await listRequests()).toEqual([]);
  });

  it("an invoice over $5,000 waits for the finance lead", async () => {
    // The model is sure of every field, and then doubts the total too.
    for (const confidence of [{}, { total: 0.4 }] as Record<string, number>[]) {
      await query("DELETE FROM notifications");
      const invoice = { ...ACME_INVOICE, total: 7200 };
      model.current = mockAgentModel(
        ...scripted("invoice", invoice, confidence),
      );
      const { id, events } = await received();
      await engine().executeStep("review", { events });

      const item = await getItem(id);
      expect(item).toMatchObject({
        status: "awaiting_review",
        review: ["total"],
      });
      // The record stays as the model read it: the flag is not part of it.
      expect(item?.record).toEqual(invoice);
      expect(await listNotifications()).toMatchObject([
        {
          recipient: "finance_lead",
          message:
            "Check total on invoice-4471.pdf: the total is over the threshold.",
          link: "/admin/inbox",
        },
      ]);
    }
  });

  it("files an invoice at the threshold without a review", async () => {
    model.current = mockAgentModel(
      ...scripted("invoice", { ...ACME_INVOICE, total: 5000 }, {}),
    );
    const { id, events } = await received();
    const { result } = await engine().execute({ events });
    expect(result).toMatchObject({ status: "stored" });
    expect(await getItem(id)).toMatchObject({ status: "stored", review: [] });
  });

  it("reads the file with the real classify and extract, writing each outcome to the row", async () => {
    model.current = traced(
      mockAgentModel(...scripted("email", DAMAGED_DELIVERY, { urgency: 0.95 })),
    );
    const { id, events } = await received();
    const { result } = await engine().execute({ events });

    expect(result).toMatchObject({ status: "stored" });
    expect(await getItem(id)).toMatchObject({
      status: "stored",
      kind: "email",
      record: DAMAGED_DELIVERY,
      review: [],
    });
    const [request] = await listRequests();
    expect(request).toMatchObject({ team: "support", priority: "high" });
    // Both model calls are charged to the workflow.
    expect(await query("SELECT caller, name FROM traces ORDER BY seq")).toEqual(
      [
        { caller: "workflow", name: "classify" },
        { caller: "workflow", name: "extract" },
      ],
    );
  });

  it("files once when a run's steps run again", async () => {
    const { id, events } = await received();
    // The same run twice, as after results that weren't recorded.
    await engine().execute({ events, steps: read() });
    const { result } = await engine().execute({ events, steps: read() });

    // The request and its record take the inbox row's id.
    expect(result).toEqual({ status: "stored", requestId: id });
    expect(await listRequests()).toHaveLength(1);
    expect(await listDocuments(id)).toHaveLength(1);
    expect(await listNotifications()).toHaveLength(1);
  });

  it("does nothing when the event comes again for a document that has moved on", async () => {
    const { id, events } = await received();
    await engine().execute({ events, steps: read() });
    // The same event, delivered again: classify finds the row filed.
    model.current = mockAgentModel(...scripted("email", DAMAGED_DELIVERY));
    const { result } = await engine().execute({ events });
    expect(result).toEqual({ status: "skipped" });
    expect(await getItem(id)).toMatchObject({ status: "stored", kind: null });
    expect(await listRequests()).toHaveLength(1);
  });

  it("does nothing for a document taken back out of the inbox", async () => {
    const { id, events } = await received();
    await discard([id]);
    const { result } = await engine().execute({ events });
    expect(result).toEqual({ status: "skipped" });
    await expect(markFailed(id, new Error("gone"))).resolves.toBeUndefined();
  });

  it("refuses a correction to a field that wasn't in doubt", async () => {
    const { id, events } = await received();
    const { error } = await engine({
      id,
      decision: "approve",
      corrected: { total: 1 },
    }).execute({ events, steps: read(["tax"]) });
    expect(error).toMatchObject({
      name: "NonRetriableError",
      message: "The review corrected total, which weren't in doubt.",
    });
    expect(await listRequests()).toEqual([]);
  });
});

describe("markFailed, after the last retry", () => {
  it("marks the row failed with the error, but leaves a filed one filed", async () => {
    const { id } = await received();
    await markFailed(id, new Error("The model is down. ".repeat(50)));
    const failed = await getItem(id);
    expect(failed?.status).toBe("failed");
    expect(failed?.error).toHaveLength(500);

    const filed = await received();
    await updateItem(filed.id, { status: "stored" });
    await markFailed(filed.id, new Error("The message failed."));
    expect(await getItem(filed.id)).toMatchObject({
      status: "stored",
      error: null,
    });
  });
});
