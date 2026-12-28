import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const path = vi.hoisted(() => ({ current: "/admin" }));

vi.mock("next/navigation", () => ({
  usePathname: () => path.current,
}));

import { AdminNav, isActive } from "../admin-nav";

describe("isActive", () => {
  it("marks /admin only on the overview itself", () => {
    expect(isActive("/admin", "/admin")).toBe(true);
    expect(isActive("/admin", "/admin/settings")).toBe(false);
  });

  it("marks a section on its page and its sub-pages", () => {
    expect(isActive("/admin/settings", "/admin/settings")).toBe(true);
    expect(isActive("/admin/settings", "/admin/settings/team")).toBe(true);
    expect(isActive("/admin/settings", "/admin/settingsx")).toBe(false);
  });
});

describe("AdminNav", () => {
  it("links to the overview, the inbox, the traces, the prompts and settings", () => {
    const markup = renderToStaticMarkup(<AdminNav />);
    expect(markup).toContain('href="/admin"');
    expect(markup).not.toContain("/admin/assistant");
    expect(markup).toContain('href="/admin/inbox"');
    expect(markup).toContain('href="/admin/traces"');
    expect(markup).toContain('href="/admin/evals"');
    expect(markup).toContain('href="/admin/prompts"');
    expect(markup).toContain('href="/admin/tickets"');
    expect(markup).toContain('href="/admin/settings"');
  });

  it("marks the current page, and only that one", () => {
    path.current = "/admin/settings";
    const markup = renderToStaticMarkup(<AdminNav />);
    expect(markup.match(/aria-current="page"/g)).toHaveLength(1);
    const current = markup.match(/<a [^>]*aria-current="page"[^>]*>/)?.[0];
    expect(current).toContain('href="/admin/settings"');
  });
});
