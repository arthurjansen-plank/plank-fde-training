import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { type InboxItem, isMoving } from "@/lib/inbox";

import { InboxTable } from "../inbox-table";
import { Outbox } from "../outbox";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {} }),
}));

const ID = "3f0c6f0e-8f5b-4d55-9d0e-3f6f6c1f0a11";
const item = (changes: Partial<InboxItem> = {}): InboxItem => ({
  id: ID,
  name: "invoice-1.pdf",
  mediaType: "application/pdf",
  uploader: "9d0e3f0c-8f5b-4d55-9d0e-3f6f6c1f0a22",
  status: "received",
  kind: null,
  record: null,
  confidence: null,
  review: null,
  requestId: null,
  error: null,
  createdAt: new Date("2026-12-17T09:14:00Z"),
  updatedAt: new Date("2026-12-17T09:14:00Z"),
  ...changes,
});
const table = (changes?: Partial<InboxItem>) =>
  renderToStaticMarkup(<InboxTable items={[item(changes)]} />);

describe("InboxTable", () => {
  it("offers Approve and Reject, with the values to check, only on a row that waits", () => {
    const html = table({
      status: "awaiting_review",
      kind: "invoice",
      record: { tax: 151.35, total: 1551.35 },
      review: ["tax"],
    });
    expect(html).toContain("Needs review");
    expect(html).toMatch(/Tax:<\/span> 151\.35/);
    expect(html).not.toContain("1551.35");
    expect(html).toContain(">Approve</button>");
    expect(html).toContain(">Reject</button>");

    for (const status of ["received", "stored", "rejected"] as const) {
      expect(table({ status, review: ["tax"] })).not.toContain("<button");
    }
  });

  it("links a filed row to its request, and keeps a failed one's error to itself", () => {
    expect(table({ status: "stored", requestId: ID })).toContain(
      `href="/requests/${ID}"`,
    );
    const failed = table({ status: "failed", error: "connect 10.0.0.1:5432" });
    expect(failed).toContain("Reading it failed. Upload it again.");
    expect(failed).not.toContain("10.0.0.1");
  });

  it("never shows who uploaded: a visitor's id is their identity", () => {
    expect(table()).not.toContain(item().uploader);
  });

  it("says when the inbox is empty", () => {
    expect(renderToStaticMarkup(<InboxTable items={[]} />)).toContain(
      "No documents yet",
    );
  });
});

describe("Outbox", () => {
  it("names the recipient, never by a visitor's id", () => {
    const html = renderToStaticMarkup(
      <Outbox
        messages={[item().uploader, "reviewers", "finance", "ops"].map(
          (recipient, i) => ({
            id: `${i}`,
            recipient,
            message: `Message ${i}`,
            link: "/admin/inbox",
            createdAt: new Date("2026-12-17T09:14:00Z"),
          }),
        )}
      />,
    );
    expect(html).toContain("Uploader");
    expect(html).toContain(">Ops<");
    expect(html).toContain("Reviewers");
    expect(html).toContain("Finance");
    expect(html).not.toContain(item().uploader);
  });
});

describe("isMoving", () => {
  it("is true while a run reads the document, until it stands still", () => {
    const soon = Date.parse("2026-12-17T09:15:00Z");
    expect(isMoving(item(), soon)).toBe(true);
    expect(isMoving(item({ status: "extracted" }), soon)).toBe(true);
    expect(isMoving(item({ status: "awaiting_review" }), soon)).toBe(false);
    expect(isMoving(item(), soon + 10 * 60_000)).toBe(false);
  });
});
