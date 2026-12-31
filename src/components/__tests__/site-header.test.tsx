import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { Account, SiteHeader } from "@/components/site-header";
import { createUser, issueKey, startSession } from "@/lib/auth";

const jar = vi.hoisted(() => ({ token: undefined as string | undefined }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.token ? { name, value: jar.token } : undefined),
  }),
}));

describe("SiteHeader's account", () => {
  it("shows Sign in to anyone without a session", async () => {
    jar.token = undefined;

    expect(renderToStaticMarkup(await Account())).toContain('href="/sign-in"');
  });

  it("names the signed-in user and role, with Sign out", async () => {
    const user = await createUser({
      name: "Ana",
      kind: "person",
      role: "admin",
    });
    const { key } = await issueKey(user.id);
    jar.token = (await startSession(key))?.token;

    const markup = renderToStaticMarkup(await Account());

    expect(markup).toContain("Ana · admin");
    expect(markup).toContain("Sign out");
    expect(markup).not.toContain('href="/sign-in"');
  });
});

describe("SiteHeader", () => {
  const markup = renderToStaticMarkup(<SiteHeader />);

  it("leaves out who is signed in on a fully static page", () => {
    const fixed = renderToStaticMarkup(<SiteHeader account={false} />);
    expect(fixed).toContain('href="/sign-in"');
    expect(fixed).not.toContain("<!--$");
  });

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
      "/sign-in",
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
