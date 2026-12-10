import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SiteHeader } from "@/components/site-header";

describe("SiteHeader", () => {
  const markup = renderToStaticMarkup(<SiteHeader />);

  it("shows the product name", () => {
    expect(markup).toContain("WorkBot");
  });

  it("links to the home page", () => {
    expect(markup).toContain('href="/"');
  });

  it("links to the chat", () => {
    expect(markup).toContain('href="/chat"');
  });

  it("links to the chat history", () => {
    expect(markup).toContain('href="/chat/history"');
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

  it("links to the settings page", () => {
    expect(markup).toContain('href="/admin/settings"');
  });
});
