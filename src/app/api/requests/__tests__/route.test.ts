import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it } from "vitest";

import { clearRequests } from "@/lib/requests";

import { GET, POST } from "../route";
import { ErrorResponse, RequestResponse, RequestsResponse } from "../types";

const URL = "http://localhost/api/requests";

function post(body: string): NextRequest {
  return new NextRequest(URL, { method: "POST", body });
}

const valid = {
  title: "Order new laptops",
  details: "Three for the new hires.",
  team: "finance",
  priority: "high",
};

describe("/api/requests", () => {
  beforeEach(async () => {
    await clearRequests();
  });

  it("GET answers 200 with an empty list at first", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(RequestsResponse.parse(await res.json())).toEqual({ requests: [] });
  });

  it("POST answers 201 with the created request", async () => {
    const res = await POST(post(JSON.stringify(valid)));
    expect(res.status).toBe(201);
    const { request } = RequestResponse.parse(await res.json());
    expect(request).toMatchObject({ ...valid, status: "open" });
  });

  it("GET lists posted requests, newest first", async () => {
    await POST(post(JSON.stringify({ ...valid, title: "First request" })));
    await POST(post(JSON.stringify({ ...valid, title: "Second request" })));
    const { requests } = RequestsResponse.parse(await (await GET()).json());
    expect(requests.map((r) => r.title)).toEqual([
      "Second request",
      "First request",
    ]);
  });

  it("POST answers 400 with the issues when a field is invalid", async () => {
    const res = await POST(post(JSON.stringify({ ...valid, team: "legal" })));
    expect(res.status).toBe(400);
    const body = ErrorResponse.parse(await res.json());
    expect(body.issues[0].path).toEqual(["team"]);
  });

  it("POST answers 400 when the body is not JSON, and stores nothing", async () => {
    const res = await POST(post("not json"));
    expect(res.status).toBe(400);
    ErrorResponse.parse(await res.json());
    const { requests } = RequestsResponse.parse(await (await GET()).json());
    expect(requests).toEqual([]);
  });
});
