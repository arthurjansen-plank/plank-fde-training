import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { query } from "@/lib/db";
import { clearRequests, listRequests } from "@/lib/requests";
import { mockObjectModel } from "@/test/mock-model";

import { POST } from "../route";
import {
  ErrorResponse,
  FailureResponse,
  IntakeResponse,
  MAX_BODY_BYTES,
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
  return new NextRequest("http://localhost/api/intake", {
    method: "POST",
    headers: { "x-forwarded-for": crypto.randomUUID(), ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const MESSAGE =
  "Hello, the label printer in warehouse B jams on every print. Thanks, Dana";

describe("POST /api/intake", () => {
  beforeEach(async () => {
    await clearRequests();
    tracked.length = 0;
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("answers 201 with the request the message became, and tracks it as api", async () => {
    model.current = mockObjectModel({
      title: "Label printer in warehouse B jams",
      body: "The label printer in warehouse B jams on every print.",
      team: "operations",
      priority: "high",
    });
    const res = await POST(post({ message: MESSAGE }));
    expect(res.status).toBe(201);
    const { request } = IntakeResponse.parse(await res.json());
    expect(request).toMatchObject({ team: "operations", priority: "high" });
    expect((await listRequests()).map((r) => r.id)).toEqual([request.id]);
    expect(tracked).toEqual([
      {
        event: "request_submitted",
        props: { requestId: request.id, team: "operations", channel: "api" },
      },
    ]);
  });

  it("records the model call under api", async () => {
    model.current = mockObjectModel({
      title: "Printer jams",
      body: "It jams.",
      team: "operations",
      priority: "low",
    });
    await query("DELETE FROM traces");
    await POST(post({ message: MESSAGE }));
    expect(await query("SELECT * FROM traces")).toMatchObject([
      { tenant: "api", name: "intake", ok: true, input: 10, output: 5 },
    ]);
  });

  it("answers 400 for a message too short, too long or missing", async () => {
    for (const body of [
      { message: "hi" },
      { message: "x".repeat(10_001) },
      {},
      "not json",
    ]) {
      const res = await POST(post(body));
      expect(res.status).toBe(400);
      expect(
        ErrorResponse.parse(await res.json()).issues.length,
      ).toBeGreaterThan(0);
    }
    expect(await listRequests()).toEqual([]);
  });

  it("answers 413 for a body over the cap", async () => {
    const res = await POST(post({ message: "x".repeat(MAX_BODY_BYTES) }));
    expect(res.status).toBe(413);
  });

  it("answers 502 and files nothing when the model's triage is unusable", async () => {
    model.current = mockObjectModel({ title: "x", team: "nobody" });
    const res = await POST(post({ message: MESSAGE }));
    expect(res.status).toBe(502);
    expect(FailureResponse.parse(await res.json()).error).toMatch(
      /could not triage/,
    );
    expect(await listRequests()).toEqual([]);
    expect(tracked).toEqual([]);
  });
});
