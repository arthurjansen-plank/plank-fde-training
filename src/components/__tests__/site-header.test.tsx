import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SiteHeader } from "@/components/site-header";

describe("SiteHeader", () => {
  const markup = renderToStaticMarkup(<SiteHeader />);

  it("shows the product name", () => {
    expect(markup).toContain("WorkBot");
  });

  it("names its navigation Main", () => {
    expect(markup).toMatch(/<nav[^>]*aria-label="Main"/);
  });

  it("keeps every link in order", () => {
    const hrefs = [...markup.matchAll(/href="([^"]*)"/g)].map(
      ([, href]) => href,
    );

    expect(hrefs).toEqual([
      "/",
      "/chat",
      "/voice",
      "/dashboards",
      "/requests",
      "/policies",
      "/admin",
      "/settings",
    ]);
  });

  it("links to the home page", () => {
    expect(markup).toContain('href="/"');
  });

  it("links to the chat", () => {
    expect(markup).toContain('href="/chat"');
  });

  it("links to the dashboards", () => {
    expect(markup).toContain('href="/dashboards"');
  });

  it("links to the requests list", () => {
    expect(markup).toContain('href="/requests"');
  });

  it("links to the policies", () => {
    expect(markup).toContain('href="/policies"');
  });

  it("links to the admin console", () => {
    expect(markup).toContain('href="/admin"');
  });

  it("links to the visitor's settings page", () => {
    expect(markup).toContain('href="/settings"');
  });
});
