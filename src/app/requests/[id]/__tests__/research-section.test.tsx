import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { Report } from "@/lib/reports";

import { ResearchSection } from "../research-section";

vi.mock("../actions", () => ({ investigateRequest: vi.fn() }));

const requestId = "00000000-0000-4000-8000-000000000001";

const report: Report = {
  id: "00000000-0000-4000-8000-000000000002",
  requestId,
  report:
    "## Summary\n\nSupport can't approve it alone [policies/refunds#who-can-refund-what].",
  findings: [
    {
      text: "Up to US$200 without approval",
      source: "policies/refunds#who-can-refund-what",
    },
    {
      text: "Example Domain is for documentation",
      source: "https://example.com",
    },
  ],
  dollars: 0.0312,
  createdAt: new Date("2026-12-15T14:06:00.000Z"),
};

describe("ResearchSection", () => {
  it("shows the latest report: date, findings count, cost, the report and each source", () => {
    const html = renderToStaticMarkup(
      <ResearchSection requestId={requestId} report={report} />,
    );
    expect(html).toContain("Research");
    expect(html).toContain("UTC");
    expect(html).toMatch(/data-research="findings"><b[^>]*>2<\/b> findings/);
    expect(html).toMatch(/data-research="cost"><b[^>]*>\$0\.031<\/b>/);
    // The report is Markdown, rendered as HTML.
    expect(html).toMatch(/<h2[^>]*>Summary<\/h2>/);
    expect(html).toContain("[policies/refunds#who-can-refund-what]");
    expect(html).toMatch(/\[<a [^>]*>https:\/\/example\.com<\/a>\]/);
    expect(html).toContain("Investigate again");
  });

  it("links a web source and leaves a knowledge source as text", () => {
    const findings = [
      ...report.findings,
      { text: "An insecure page", source: "http://example.org" },
      { text: "Not a web page", source: "javascript:alert(1)" },
    ];
    const html = renderToStaticMarkup(
      <ResearchSection
        requestId={requestId}
        report={{ ...report, findings }}
      />,
    );
    const links = html.match(/<a [^>]*>/g) ?? [];
    expect(links).toHaveLength(2);
    expect(links[0]).toContain('href="https://example.com"');
    expect(links[1]).toContain('href="http://example.org"');
    for (const link of links) {
      expect(link).toContain('rel="noreferrer"');
      expect(link).toContain('target="_blank"');
    }
    expect(html).toContain("[policies/refunds#who-can-refund-what]");
    expect(html).toContain("[javascript:alert(1)]");
  });

  it("says there is no report yet, and offers Investigate", () => {
    const html = renderToStaticMarkup(
      <ResearchSection requestId={requestId} report={undefined} />,
    );
    expect(html).toContain("No report yet");
    expect(html).toContain("<form");
    expect(html).toMatch(/>Investigate<\/button>/);
    expect(html).not.toContain("Investigate again");
  });
});
