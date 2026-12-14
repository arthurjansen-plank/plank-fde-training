import { describe, expect, it } from "vitest";

import {
  getDocument,
  isDocumentFile,
  listDocuments,
  parseDocument,
  parsePath,
} from "@/lib/knowledge";

const valid = `---
title: Using the billing tool
summary: How support issues a refund.
owner: Support
updated: 2026-11-20
---

## Issuing a refund in the billing tool

Open the payment.
`;

describe("parsePath", () => {
  it("splits a section and a slug", () => {
    expect(parsePath("manuals/billing-tool")).toEqual({
      section: "manuals",
      slug: "billing-tool",
    });
  });

  it("refuses unknown sections, bad slugs and anything that leaves the folder", () => {
    for (const bad of [
      "drafts/notes",
      "manuals/Billing_Tool",
      "manuals",
      "manuals/a/b",
      "../package",
      "policies/../../package",
      "",
    ]) {
      expect(parsePath(bad), bad).toBeNull();
    }
  });
});

describe("parseDocument", () => {
  it("reads the front matter, the section and the body", () => {
    expect(parseDocument("manuals/billing-tool", valid)).toEqual({
      path: "manuals/billing-tool",
      section: "manuals",
      slug: "billing-tool",
      title: "Using the billing tool",
      summary: "How support issues a refund.",
      owner: "Support",
      updated: "2026-11-20",
      body: "## Issuing a refund in the billing tool\n\nOpen the payment.",
    });
  });

  it("names the file when the path or the front matter is wrong", () => {
    expect(() => parseDocument("drafts/x", valid)).toThrow(
      "content/knowledge/drafts/x.md: the file must sit in a section folder",
    );
    expect(() => parseDocument("it/vpn", "## No front matter")).toThrow(
      "content/knowledge/it/vpn.md: front matter between --- lines is missing",
    );
    expect(() =>
      parseDocument("it/vpn", valid.replace("owner: Support\n", "")),
    ).toThrow(/owner/);
  });
});

describe("isDocumentFile", () => {
  it("takes Markdown files but not CLAUDE.md", () => {
    expect(isDocumentFile("vpn.md")).toBe(true);
    expect(isDocumentFile("CLAUDE.md")).toBe(false);
    expect(isDocumentFile("notes.txt")).toBe(false);
  });
});

// These read the real files in content/knowledge/.
describe("listDocuments and getDocument", () => {
  it("lists only the sections asked for, without bodies", async () => {
    const docs = await listDocuments(["faq", "policies"]);
    expect(new Set(docs.map((d) => d.section))).toEqual(
      new Set(["policies", "faq"]),
    );
    // Sections keep their order (policies before faq), titles sorted in each.
    expect(docs[0].section).toBe("policies");
    expect(docs.at(-1)!.section).toBe("faq");
    expect(docs[0]).not.toHaveProperty("body");
  });

  it("reads one document with its body, or null", async () => {
    const vpn = await getDocument("it/vpn");
    expect(vpn?.title).toBe("Connecting to the company VPN");
    expect(vpn?.body).toContain("## When the VPN is required");
    expect(await getDocument("it/no-such-guide")).toBeNull();
    expect(await getDocument("../package")).toBeNull();
  });
});
