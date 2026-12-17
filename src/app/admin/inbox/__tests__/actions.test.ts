import { beforeEach, describe, expect, it, vi } from "vitest";

import { inngest } from "@/inngest/client";
import { query } from "@/lib/db";
import { listInbox, receive, updateItem } from "@/lib/inbox";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/cache")>()),
  refresh,
}));
const visitor = "3f0c6f0e-8f5b-4d55-9d0e-3f6f6c1f0a11";
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: visitor }) }),
}));

const send = vi.spyOn(inngest, "send");

// The hourly caps live in the module, so each test loads it fresh.
let actions: typeof import("../actions");
beforeEach(async () => {
  vi.resetModules();
  vi.doMock("@/inngest/client", () => ({ inngest }));
  actions = await import("../actions");
  await query("DELETE FROM inbox");
  send.mockReset().mockResolvedValue({ ids: [] });
  refresh.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

const pdf = (name: string) => new File(["%PDF-1.4 …"], name);
function form(...files: File[]): FormData {
  const data = new FormData();
  for (const file of files) data.append("documents", file);
  return data;
}
const upload = (...files: File[]) =>
  actions.uploadDocuments(undefined, form(...files));

describe("uploadDocuments", () => {
  it("keeps each file and sends one event each, in one call", async () => {
    expect(await upload(pdf("a.pdf"), pdf("b.pdf"))).toBeUndefined();
    const rows = await query(
      "SELECT id, name, status, uploader FROM inbox ORDER BY seq",
    );
    expect(rows).toMatchObject([
      { name: "a.pdf", status: "received", uploader: visitor },
      { name: "b.pdf", status: "received", uploader: visitor },
    ]);
    expect(send).toHaveBeenCalledOnce();
    expect(send.mock.calls[0][0]).toMatchObject(
      rows.map(({ id }) => ({ name: "document/received", data: { id } })),
    );
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("deletes the rows and says so when the events can't be sent", async () => {
    send.mockRejectedValue(new Error("fetch failed"));
    expect(await upload(pdf("a.pdf"), pdf("b.pdf"))).toMatch(
      /didn't answer. Nothing was uploaded/,
    );
    expect(await query("SELECT id FROM inbox")).toEqual([]);
  });

  it("refuses the batch for one bad file, for none, and for 11", async () => {
    expect(await upload(pdf("a.pdf"), new File(["MZ"], "renamed.pdf"))).toBe(
      "renamed.pdf: Send a PDF, PNG, JPEG or WebP file.",
    );
    expect(await upload()).toBe("Choose a PDF or an image.");
    expect(
      await upload(...Array.from({ length: 11 }, (_, i) => pdf(`${i}.pdf`))),
    ).toBe("Upload at most 10 documents at a time.");
    expect(await query("SELECT id FROM inbox")).toEqual([]);
    expect(send).not.toHaveBeenCalled();
  });

  it("takes 20 batches an hour", async () => {
    for (let i = 0; i < 20; i++) {
      expect(await upload(pdf("a.pdf"))).toBeUndefined();
    }
    expect(await upload(pdf("a.pdf"))).toMatch(/^Too many uploads for now/);
    expect(send).toHaveBeenCalledTimes(20);
  });
});

describe("review", () => {
  async function item(status: "received" | "awaiting_review") {
    const { id } = await receive({
      name: "a.pdf",
      data: new TextEncoder().encode("%PDF-1.4 …"),
      uploader: visitor,
    });
    await updateItem(id, { status });
    return id;
  }

  it("sends the decision for a document that waits", async () => {
    const id = await item("awaiting_review");
    expect(await actions.review(id, "approve")).toBeUndefined();
    expect(await actions.review(id, "reject")).toBeUndefined();
    expect(send.mock.calls.map(([event]) => event)).toMatchObject([
      {
        name: "document/reviewed",
        data: { id, decision: "approve", corrected: {} },
      },
      { name: "document/reviewed", data: { id, decision: "reject" } },
    ]);
  });

  it("sends nothing for a forged argument or a document that doesn't wait", async () => {
    const waits = await item("awaiting_review");
    for (const [id, decision] of [
      [await item("received"), "approve"],
      [crypto.randomUUID(), "approve"],
      ["1; DROP TABLE inbox", "approve"],
      [waits, "file"],
    ]) {
      expect(await actions.review(id, decision as "approve")).toBe(
        "This document isn't waiting for a review.",
      );
    }
    expect(send).not.toHaveBeenCalled();
    expect(await listInbox()).toHaveLength(2);
  });

  it("says so when the answer can't be sent", async () => {
    send.mockRejectedValue(new Error("fetch failed"));
    expect(await actions.review(await item("awaiting_review"), "approve")).toBe(
      "The workflow engine didn't answer. Try again in a moment.",
    );
  });
});

describe("runReminders", () => {
  it("asks for the reminders, 10 times an hour", async () => {
    for (let i = 0; i < 10; i++) {
      expect(await actions.runReminders()).toBeUndefined();
    }
    expect(send.mock.calls[0][0]).toMatchObject({
      name: "reminders/requested",
    });
    expect(await actions.runReminders()).toMatch(/ran enough for now/);
    expect(send).toHaveBeenCalledTimes(10);
  });
});
