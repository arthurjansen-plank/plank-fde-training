import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/cache")>()),
  io: async () => {},
}));

import AdminOverviewPage from "../page";

describe("/admin", () => {
  it("announces that the overview is loading", () => {
    const html = renderToStaticMarkup(<AdminOverviewPage />);
    expect(html).toContain('role="status"');
    // As text inside the region, which a screen reader announces, not only
    // as its label, which it doesn't.
    expect(html).toContain('<span class="sr-only">Loading overview</span>');
  });

  it("keeps the three skeleton cards as they were", () => {
    const html = renderToStaticMarkup(<AdminOverviewPage />);
    const card = '<div class="h-24 animate-pulse rounded-xl bg-muted"></div>';
    expect(html.split(card)).toHaveLength(4);
  });
});
