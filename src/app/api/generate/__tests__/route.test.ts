import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { clearRequests, createRequest } from "@/lib/requests";
import { mockModel } from "@/test/mock-model";

import { maxDuration, POST } from "../route";
import { ErrorResponse, RateLimitResponse } from "../types";

// The route builds its model with the Anthropic adapter; here the adapter
// returns a scripted model, so no request leaves the test. Requests live in
// the in-memory Postgres.
const model = vi.hoisted(() => ({ current: undefined as unknown }));
vi.mock("@ai-sdk/anthropic", () => ({
  createAnthropic: () => () => model.current,
}));

const URL = "http://localhost/api/generate";

function post(body: unknown, headers: Record<string, string> = {}) {
  return new NextRequest(URL, {
    method: "POST",
    headers,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const PATCHES = [
  '{"op":"add","path":"/root","value":"page"}',
  '{"op":"add","path":"/elements/page","value":{"type":"Page","props":{"title":"Open requests","description":null},"children":[]}}',
];

describe("POST /api/generate", () => {
  beforeEach(async () => {
    await clearRequests();
  });

  it("streams the page's JSON patches, built on the live requests", async () => {
    await createRequest({
      title: "Renew the office lease",
      team: "operations",
    });
    const scripted = mockModel({ text: `${PATCHES.join("\n")}\n` });
    model.current = scripted;

    const res = await POST(post({ prompt: "Show the open requests" }));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/plain");
    const lines = (await res.text()).trim().split("\n");
    expect(JSON.parse(lines[0])).toMatchObject({ op: "add", path: "/root" });
    expect(lines).toEqual(PATCHES);

    const sent = JSON.stringify(scripted.doStreamCalls[0].prompt);
    expect(sent).toContain("Renew the office lease");
    expect(sent).toContain("Show the open requests");
  });

  it("sends the page on screen when the request edits it", async () => {
    const scripted = mockModel({ text: PATCHES[0] });
    model.current = scripted;
    const currentSpec = {
      root: "page",
      elements: {
        page: { type: "Page", props: { title: "Old title" }, children: [] },
      },
      state: {},
    };
    const res = await POST(post({ prompt: "Rename it", currentSpec }));
    expect(res.status).toBe(200);
    await res.text();
    expect(JSON.stringify(scripted.doStreamCalls[0].prompt)).toContain(
      "Old title",
    );
  });

  it("treats the empty page useUIStream sends as a new page", async () => {
    const scripted = mockModel({ text: PATCHES[0] });
    model.current = scripted;
    const res = await POST(
      post({
        prompt: "A dashboard",
        context: {},
        currentSpec: { root: "", elements: {} },
      }),
    );
    expect(res.status).toBe(200);
    await res.text();
    expect(JSON.stringify(scripted.doStreamCalls[0].prompt)).not.toContain(
      "CURRENT UI STATE",
    );
  });

  it("answers 400 to an empty prompt", async () => {
    const res = await POST(post({ prompt: "   " }));
    expect(res.status).toBe(400);
    const body = ErrorResponse.parse(await res.json());
    expect(body.issues[0].path).toEqual(["prompt"]);
  });

  it("answers 400 to a page that is not a spec", async () => {
    const res = await POST(
      post({ prompt: "Edit it", currentSpec: { elements: [] } }),
    );
    expect(res.status).toBe(400);
    const body = ErrorResponse.parse(await res.json());
    expect(body.issues[0].path[0]).toBe("currentSpec");
  });

  it("answers 400 when the spec's root is not one of its elements", async () => {
    const res = await POST(
      post({ prompt: "Edit it", currentSpec: { root: "main", elements: {} } }),
    );
    expect(res.status).toBe(400);
    const body = ErrorResponse.parse(await res.json());
    expect(body.issues[0].path).toEqual(["currentSpec", "root"]);
  });

  it("answers 400 to broken JSON", async () => {
    const res = await POST(post("{not json"));
    expect(res.status).toBe(400);
  });

  it("answers 413 to a body over the limit", async () => {
    const res = await POST(post({ prompt: "x".repeat(300_000) }));
    expect(res.status).toBe(413);
  });

  it("answers 429 after too many requests from one visitor", async () => {
    model.current = mockModel({ text: PATCHES[0] });
    const visitor = { cookie: "visitor=0c1d2e3f-0000-4000-8000-00000000937e" };
    let last: Response | undefined;
    for (let i = 0; i < 21; i++) {
      last = await POST(post({ prompt: "A page" }, visitor));
    }
    expect(last?.status).toBe(429);
    expect(last?.headers.get("Retry-After")).toBeTruthy();
    RateLimitResponse.parse(await last?.json());
  });

  it("may run for a minute on Vercel", () => {
    expect(maxDuration).toBe(60);
  });
});
