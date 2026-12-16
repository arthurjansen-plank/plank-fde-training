import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

// A Vercel deploy whose signing key went missing: the client is still in
// cloud mode, so the route refuses every call (it can't check a signature)
// instead of serving its functions unsigned.
vi.mock("@/lib/config", async (importOriginal) => {
  const { config } = await importOriginal<typeof import("@/lib/config")>();
  return {
    config: {
      ...config,
      environment: "production",
      inngest: { eventKey: undefined, signingKey: undefined },
    },
  };
});

const { GET, POST } = await import("../route");

const context = { params: Promise.resolve({}) };

describe("/api/inngest on a deploy without its signing key", () => {
  it("tells nothing about its functions", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await GET(
      new NextRequest("http://localhost/api/inngest"),
      context,
    );
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain("function_count");
  });

  it("refuses an unsigned call to run a function", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await POST(
      new NextRequest(
        "http://localhost/api/inngest?fnId=workbot-document-approval&stepId=step",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            event: { name: "document/received", data: {} },
            events: [],
            steps: {},
            ctx: {},
          }),
        },
      ),
      context,
    );
    expect(res.status).toBeGreaterThanOrEqual(400);
  });
});
