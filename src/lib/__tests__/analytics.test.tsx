import { renderToReadableStream } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Mocks for the request and the platform: the visitor cookie, after()
// (collected, so a test decides when "after the response" is), and the
// PostHog settings.
const state = vi.hoisted(() => ({
  visitor: undefined as string | undefined,
  cookieReads: 0,
  pending: [] as (() => Promise<void> | void)[],
  posthog: { key: "phc_test", host: "https://ph.example.com" } as {
    key: string;
    host: string;
  } | null,
}));

vi.mock("next/headers", () => ({
  cookies: async () => {
    state.cookieReads++;
    return {
      get: (name: string) =>
        name === "visitor" && state.visitor
          ? { name, value: state.visitor }
          : undefined,
    };
  },
}));

vi.mock("next/server", () => ({
  after: (callback: () => Promise<void> | void) => {
    state.pending.push(callback);
  },
  connection: async () => {},
}));

vi.mock("@/lib/config", () => ({
  config: {
    get posthog() {
      return state.posthog;
    },
  },
}));

import { Track, track } from "@/lib/analytics";

const fetchMock = vi.fn<typeof fetch>(async () => new Response("{}"));

async function runAfter() {
  const callbacks = state.pending.splice(0);
  for (const callback of callbacks) await callback();
}

function sent() {
  return fetchMock.mock.calls.map(([url, init]) => ({
    url: String(url),
    body: JSON.parse(String((init as RequestInit).body)),
  }));
}

beforeEach(() => {
  state.visitor = "6f1c2a7e-0000-4000-8000-000000000001";
  state.cookieReads = 0;
  state.pending.length = 0;
  state.posthog = { key: "phc_test", host: "https://ph.example.com" };
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("track", () => {
  it("without POSTHOG_KEY does nothing at all: no cookie read, no post", async () => {
    state.posthog = null;
    await track("request_viewed", { requestId: "r1" });
    await runAfter();
    expect(state.cookieReads).toBe(0);
    expect(state.pending).toHaveLength(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts nothing until after the response is sent", async () => {
    await track("request_viewed", { requestId: "r1" });
    expect(fetchMock).not.toHaveBeenCalled();
    await runAfter();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("posts the event to PostHog's capture endpoint, as the visitor, anonymously", async () => {
    await track("request_submitted", {
      requestId: "r1",
      team: "finance",
      channel: "form",
    });
    await runAfter();
    const [{ url, body }] = sent();
    expect(url).toBe("https://ph.example.com/i/v0/e/");
    expect(body).toMatchObject({
      api_key: "phc_test",
      event: "request_submitted",
      distinct_id: state.visitor,
      properties: {
        requestId: "r1",
        team: "finance",
        $process_person_profile: false,
      },
    });
    expect(Number.isNaN(Date.parse(body.timestamp))).toBe(false);
  });

  it("without a visitor cookie, uses a one-off id instead of lumping strangers together", async () => {
    state.visitor = undefined;
    await track("request_viewed", { requestId: "r1" });
    await track("request_viewed", { requestId: "r2" });
    await runAfter();
    const [a, b] = sent().map((s) => s.body.distinct_id);
    expect(a).toMatch(/^[0-9a-f-]{36}$/);
    expect(a).not.toBe(b);
  });

  it("never throws when PostHog is down: the page must not break for analytics", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    await track("request_viewed", { requestId: "r1" });
    await expect(runAfter()).resolves.toBeUndefined();
    expect(logged).toHaveBeenCalled();
  });
});

describe("Track", () => {
  it("renders nothing visible and records the page view", async () => {
    const stream = await renderToReadableStream(
      <main>
        <Track event="request_form_viewed" />
      </main>,
    );
    await stream.allReady;
    const html = await new Response(stream).text();
    expect(html.replace(/<!--.*?-->/g, "")).toBe("<main></main>");
    await runAfter();
    expect(sent().map((s) => s.body.event)).toEqual(["request_form_viewed"]);
  });
});
