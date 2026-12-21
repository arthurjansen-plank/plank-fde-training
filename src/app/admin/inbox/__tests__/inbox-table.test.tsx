import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { InboxItem } from "@/lib/inbox";

import { InboxTable } from "../inbox-table";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {} }),
}));

const waiting: InboxItem = {
  id: "3f0c6f0e-8f5b-4d55-9d0e-3f6f6c1f0a11",
  name: "invoice-0042.pdf",
  mediaType: "application/pdf",
  uploader: "9d0e3f0c-8f5b-4d55-9d0e-3f6f6c1f0a22",
  status: "awaiting_review",
  kind: null,
  record: null,
  confidence: null,
  review: null,
  requestId: null,
  error: null,
  createdAt: new Date("2026-12-17T09:14:00Z"),
  updatedAt: new Date("2026-12-17T09:14:00Z"),
};

describe("InboxTable", () => {
  it("names Approve and Reject after the document", () => {
    const html = renderToStaticMarkup(<InboxTable items={[waiting]} />);
    expect(html).toContain('aria-label="Approve invoice-0042.pdf"');
    expect(html).toContain('aria-label="Reject invoice-0042.pdf"');
    expect(html).toContain('title="invoice-0042.pdf"');
  });
});
