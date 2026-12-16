import { beforeEach, describe, expect, it } from "vitest";

import { query } from "@/lib/db";
import {
  fileOf,
  getItem,
  listInbox,
  receive,
  updateItem,
  waitingSince,
} from "@/lib/inbox";
import { listNotifications, notify } from "@/lib/notify";

const PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3,
]);
const photo = (name = "receipt.png") =>
  receive({ name, data: PNG, uploader: "visitor-1" });

beforeEach(async () => {
  await query("DELETE FROM inbox");
  await query("DELETE FROM notifications");
});

describe("the inbox", () => {
  it("keeps the file's bytes, for a run that resumes later", async () => {
    const item = await photo();
    expect(item).toMatchObject({
      status: "received",
      kind: null,
      requestId: null,
    });
    expect(await fileOf(item.id)).toEqual({
      kind: "file",
      mediaType: "image/png",
      data: PNG,
    });
    await expect(fileOf(crypto.randomUUID())).rejects.toThrow("No inbox item");
  });

  it("takes the type from the bytes, and refuses what isn't a document or is too large", async () => {
    const renamed = { name: "x.pdf", uploader: "visitor-1" };
    await expect(
      receive({ ...renamed, data: new TextEncoder().encode("<html>") }),
    ).rejects.toThrow("Send a PDF, PNG, JPEG or WebP file.");
    const huge = new Uint8Array(10 * 1024 * 1024 + 1);
    huge.set(PNG);
    await expect(receive({ ...renamed, data: huge })).rejects.toThrow(
      "larger than 10 MB",
    );
  });

  it("writes each step's outcome, keeping what it leaves out", async () => {
    const { id } = await photo();
    await updateItem(id, {
      kind: "invoice",
      record: { tax: 1 },
      review: ["tax"],
    });
    expect(await updateItem(id, { status: "awaiting_review" })).toMatchObject({
      status: "awaiting_review",
      kind: "invoice",
      record: { tax: 1 },
      review: ["tax"],
    });
    // A column a step can't set is refused, not ignored.
    await expect(updateItem(id, { bytes: "x" } as never)).rejects.toThrow();
    await expect(
      updateItem(crypto.randomUUID(), { status: "stored" }),
    ).rejects.toThrow("No inbox item");
  });

  it("lists the newest first, and the reviews waiting longer than a day", async () => {
    const old = await photo("old.png");
    const recent = await photo("recent.png");
    for (const { id } of [old, recent]) {
      await updateItem(id, { status: "awaiting_review" });
    }
    await query(
      "UPDATE inbox SET updated_at = now() - interval '30 hours' WHERE id = $1",
      [old.id],
    );
    expect((await listInbox()).map((item) => item.name)).toEqual([
      "recent.png",
      "old.png",
    ]);
    expect((await waitingSince(24)).map((item) => item.id)).toEqual([old.id]);
    expect(await getItem("not-a-uuid")).toBeUndefined();
  });
});

describe("the outbox", () => {
  it("keeps every message, newest first, with a link inside WorkBot", async () => {
    await notify("reviewers", "Check tax on a.pdf.", "/admin/inbox");
    await notify("visitor-1", "a.pdf was filed.", "/requests/1");
    expect(await listNotifications()).toMatchObject([
      { recipient: "visitor-1" },
      { recipient: "reviewers", link: "/admin/inbox" },
    ]);
    for (const link of [
      "https://elsewhere.example",
      "//elsewhere.example",
      "/\\elsewhere.example",
      "/\t/elsewhere.example",
      "/\n/elsewhere.example",
    ]) {
      await expect(notify("x", "y", link)).rejects.toThrow("A link is a path");
    }
    const long = await notify("x", "y".repeat(5000), "/admin/inbox");
    expect(long.message).toHaveLength(1000);
    // An emoji across the cut is dropped whole, not left half.
    const emoji = await notify(
      "x",
      `${"y".repeat(998)}😀 and more`,
      "/admin/inbox",
    );
    expect(emoji.message).toBe(`${"y".repeat(998)}…`);
    expect((await notify("x", "y", "/requests/abc?tab=2")).link).toBe(
      "/requests/abc?tab=2",
    );
  });
});

describe("a message with a key", () => {
  it("goes once, however often it is sent", async () => {
    await notify("visitor-1", "a.pdf was filed.", "/requests/1", "doc-1:filed");
    await notify("visitor-1", "a.pdf was filed.", "/requests/1", "doc-1:filed");
    await notify("visitor-1", "Hello.", "/requests/1");
    await notify("visitor-1", "Hello.", "/requests/1");
    expect(await listNotifications()).toHaveLength(3);
  });
});
