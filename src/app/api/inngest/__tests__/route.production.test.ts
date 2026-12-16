import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

// A production build (on Vercel or any other host) whose signing key is missing: the client is still in
// cloud mode, so the route refuses every call (it can't check a signature)
// instead of serving its functions unsigned.
vi.mock("@/lib/config", async (importOriginal) => {
  const { config } = await importOriginal<typeof import("@/lib/config")>();
  return {
    config: {
      ...config,
      // A production build off Vercel: no VERCEL_ENV, so "development".
      environment: "development",
      isProduction: true,
      inngest: { eventKey: undefined, signingKey: undefined },
    },
  };
});

const { GET, POST } = await import("../route");

const context = { params: Promise.resolve({}) };

describe("/api/inngest on a deploy without its signing key", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("tells nothing about its functions", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await GET(
      new NextRequest("http://localhost/api/inngest"),
      context,
    );
    expect(res.status).toBe(500);
    // Refused by the signature check, not for a missing function.
    expect(JSON.stringify(logged.mock.calls)).toMatch(/no signing key found/i);
    expect(await res.text()).not.toContain("function_count");
    expect(JSON.stringify(logged.mock.calls)).toMatch(/no signing key found/i);
  });

  it("refuses an unsigned call to run a function", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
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
    expect(res.status).toBe(500);
    // Refused by the signature check, not for a missing function.
    expect(JSON.stringify(logged.mock.calls)).toMatch(/no signing key found/i);
  });
});
