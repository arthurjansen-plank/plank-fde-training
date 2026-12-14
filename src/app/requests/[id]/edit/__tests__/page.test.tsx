import { renderToReadableStream } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/cache")>()),
  io: async () => {},
}));

import { clearRequests, createRequest } from "@/lib/requests";

import EditRequestPage from "../page";

async function render(id: string) {
  const stream = await renderToReadableStream(
    <EditRequestPage
      params={Promise.resolve({ id })}
      searchParams={Promise.resolve({})}
    />,
  );
  await stream.allReady;
  return new Response(stream).text();
}

describe("/requests/<id>/edit", () => {
  beforeEach(async () => {
    await clearRequests();
  });

  it("fills the form in with the request's values", async () => {
    const request = await createRequest({
      title: "Renew the office lease",
      details: "Expires in March.",
      team: "finance",
      priority: "low",
    });
    const html = await render(request.id);
    expect(html).toContain('value="Renew the office lease"');
    expect(html).toContain("Expires in March.");
    expect(html).toMatch(/<option[^>]*value="finance"[^>]*selected/);
    expect(html).toMatch(/<option[^>]*value="low"[^>]*selected/);
    expect(html).toContain("Save changes");
    expect(html).toContain(`href="/requests/${request.id}"`); // Cancel
  });
});
