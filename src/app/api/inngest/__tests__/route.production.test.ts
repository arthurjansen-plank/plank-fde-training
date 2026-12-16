import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

// A production build (on Vercel or any other host; off Vercel there is no
// VERCEL_ENV, so the environment reads "development"), with or without its
// signing key. The client is in cloud mode either way: no call runs unsigned.
const keys = vi.hoisted(() => ({
  signingKey: undefined as string | undefined,
}));

vi.mock("@/lib/config", async (importOriginal) => {
  const { config } = await importOriginal<typeof import("@/lib/config")>();
  return {
    config: {
      ...config,
      environment: "development",
      isProduction: true,
      // A getter: the mock is built once, and each test sets its own key.
      get inngest() {
        return { eventKey: undefined, signingKey: keys.signingKey };
      },
    },
  };
});

const context = { params: Promise.resolve({}) };
const runStep = () =>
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
  );

// The route and its client, built afresh with the signing key given.
async function route(signingKey: string | undefined) {
  keys.signingKey = signingKey;
  vi.resetModules();
  return import("../route");
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("/api/inngest in a production build without its signing key", () => {
  it("tells nothing about its functions", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const { GET } = await route(undefined);
    const res = await GET(
      new NextRequest("http://localhost/api/inngest"),
      context,
    );
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain("function_count");
    // Refused because it can't check a signature, not for a missing function.
    expect(JSON.stringify(logged.mock.calls)).toMatch(/no signing key found/i);
  });

  it("refuses to run a function", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const { POST } = await route(undefined);
    expect((await POST(runStep(), context)).status).toBe(500);
    expect(JSON.stringify(logged.mock.calls)).toMatch(/no signing key found/i);
  });
});

describe("/api/inngest in a production build with its signing key", () => {
  const KEY = "signkey-test-0123456789abcdef0123456789abcdef";

  it("refuses an unsigned call to run a function", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { POST } = await route(KEY);
    expect((await POST(runStep(), context)).status).toBe(401);
  });

  it("refuses an unsigned sync, so no one can register another URL", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    // An allowed sync would call Inngest Cloud's register endpoint with the
    // URL the request came to; offline here, and it must never happen.
    const register = vi.fn(async () =>
      Response.json({ message: "Successfully registered" }),
    );
    vi.stubGlobal("fetch", register);
    const { PUT } = await route(KEY);
    const res = await PUT(
      new NextRequest("https://attacker.example/api/inngest", {
        method: "PUT",
      }),
      context,
    );
    expect(res.status).toBe(401);
    expect(register).not.toHaveBeenCalled();
  });
});
