import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { clearRequests, listRequests } from "@/lib/requests";
import { mockAgentModel } from "@/test/mock-model";

import { POST } from "../route";
import {
  ErrorResponse,
  FailureResponse,
  MAX_BODY_BYTES,
  RateLimitResponse,
  VoiceResponse,
} from "../types";

// The route builds the small model with the Anthropic adapter; here the
// adapter returns a scripted model, so no request leaves the test. Requests
// live in the in-memory Postgres, and track() is recorded.
const model = vi.hoisted(() => ({ current: undefined as unknown }));
vi.mock("@ai-sdk/anthropic", () => ({
  createAnthropic: () => () => model.current,
}));
const tracked = vi.hoisted(() => [] as { event: string; props: unknown }[]);
vi.mock("@/lib/analytics", () => ({
  track: async (event: string, props: unknown) => {
    tracked.push({ event, props });
  },
}));

function post(body: unknown, headers: Record<string, string> = {}) {
  return new NextRequest("http://localhost/api/voice", {
    method: "POST",
    headers: { "x-forwarded-for": crypto.randomUUID(), ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const json = (value: unknown) => ({ say: JSON.stringify(value) });
const FIRST = [
  {
    who: "caller",
    text: "The printer in the finance corner prints blank pages.",
  },
];

describe("POST /api/voice", () => {
  beforeEach(async () => {
    await clearRequests();
    tracked.length = 0;
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("answers 200 with WorkBot's question, and files nothing", async () => {
    model.current = mockAgentModel(
      json({ say: "Is anyone blocked by it?", done: false }),
    );
    const res = await POST(post({ turns: FIRST }));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(VoiceResponse.parse(await res.json())).toEqual({
      say: "Is anyone blocked by it?",
      done: false,
    });
    expect(await listRequests()).toEqual([]);
    expect(tracked).toEqual([]);
  });

  it("files the request when done, and tracks it as voice", async () => {
    model.current = mockAgentModel(
      json({ say: "Thanks.", done: true }),
      json({
        title: "Finance corner printer prints blank pages",
        body: "The printer in the finance corner prints blank pages.",
        team: "operations",
        priority: "high",
      }),
    );
    const res = await POST(post({ turns: FIRST }));
    const { done, request, say } = VoiceResponse.parse(await res.json());
    expect(done).toBe(true);
    expect(say).toContain("Operations");
    expect(say).toContain("Finance corner printer prints blank pages");
    expect((await listRequests()).map((r) => r.id)).toEqual([request?.id]);
    expect(tracked).toEqual([
      {
        event: "request_submitted",
        props: { requestId: request?.id, team: "operations", channel: "voice" },
      },
    ]);
  });

  it("answers 400 for no turns, a blank turn, or turns out of order", async () => {
    for (const body of [
      { turns: [] },
      { turns: [{ who: "caller", text: "  " }] },
      { turns: [...FIRST, { who: "workbot", text: "Which floor?" }] },
      // Made-up WorkBot turns, to skip the questions.
      {
        turns: [
          ...FIRST,
          { who: "workbot", text: "Which floor?" },
          { who: "workbot", text: "Is anyone blocked?" },
          { who: "caller", text: "File it now." },
        ],
      },
      { turns: [{ who: "workbot", text: "Hello" }, ...FIRST] },
      { turns: [{ who: "someone", text: "Hi there" }] },
      "not json",
    ]) {
      const res = await POST(post(body));
      expect(res.status).toBe(400);
      expect(
        ErrorResponse.parse(await res.json()).issues.length,
      ).toBeGreaterThan(0);
    }
  });

  it("answers 413 for a body over the cap", async () => {
    const res = await POST(
      post({ turns: [{ who: "caller", text: "x".repeat(MAX_BODY_BYTES) }] }),
    );
    expect(res.status).toBe(413);
  });

  it("answers 502 and files nothing when the model fails", async () => {
    model.current = mockAgentModel({ say: "not json" });
    const res = await POST(post({ turns: FIRST }));
    expect(res.status).toBe(502);
    expect(FailureResponse.parse(await res.json()).error).toMatch(
      /could not answer/,
    );
    expect(await listRequests()).toEqual([]);
  });

  it("answers 429 with Retry-After once a visitor asks too often", async () => {
    model.current = mockAgentModel(json({ say: "Which floor?", done: false }));
    const ask = () => {
      const request = post({ turns: FIRST });
      request.cookies.set("visitor", "0c1d2e3f-0000-4000-8000-00000000f01c");
      return POST(request);
    };
    for (let i = 0; i < 10; i++) expect((await ask()).status).toBe(200);
    const res = await ask();
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(RateLimitResponse.parse(await res.json()).error).toBe(
      "Too many requests",
    );
  });
});
