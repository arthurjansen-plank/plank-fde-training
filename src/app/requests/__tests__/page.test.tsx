import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/cache")>()),
  io: async () => {},
}));

import RequestsPage from "../page";

describe("/requests", () => {
  it("announces that the requests are loading", () => {
    const html = renderToStaticMarkup(
      <RequestsPage
        searchParams={Promise.resolve({})}
        params={Promise.resolve({})}
      />,
    );
    expect(html).toContain('role="status"');
    expect(html).toContain('<span class="sr-only">Loading requests</span>');
    const row = '<div class="h-10 animate-pulse rounded-md bg-muted"></div>';
    expect(html.split(row)).toHaveLength(6);
  });
});
