import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it } from "vitest";

import { clearRequests } from "@/lib/requests";

import { GET, POST } from "../route";
import { ErrorResponse, RequestResponse, RequestsResponse } from "../types";

// What a hostile or sloppy client could send /api/requests, and what must
// still be true afterwards: valid answers, no crash, nothing smuggled in.

const post = (body: BodyInit, contentType = "application/json") =>
  POST(
    new NextRequest("http://localhost/api/requests", {
      method: "POST",
      body,
      headers: { "content-type": contentType },
    }),
  );

const list = async () => RequestsResponse.parse(await (await GET()).json());

describe("/api/requests under abuse", () => {
  beforeEach(() => clearRequests());

  it.each([
    ["an empty body", ""],
    ["broken JSON", "{title:"],
    ["JSON null", "null"],
    ["a JSON array", '[{"title":"Real title","team":"finance"}]'],
    ["a JSON string", '"Real title"'],
    ["a number", "42"],
    ["deep nesting", "[".repeat(5000) + "]".repeat(5000)],
    [
      "a 1 MB title",
      JSON.stringify({ title: "x".repeat(1e6), team: "finance" }),
    ],
    [
      "a team with a null byte",
      '{"title":"Real title","team":"finance\\u0000"}',
    ],
  ])("answers 400 with issues to %s, and stores nothing", async (_n, body) => {
    const res = await post(body);
    expect(res.status).toBe(400);
    const error = ErrorResponse.parse(await res.json());
    expect(error.issues.length).toBeGreaterThan(0);
    expect((await list()).requests).toHaveLength(0);
  });

  it("ignores fields a client must not set (mass assignment)", async () => {
    // Written by hand: JSON.stringify would drop a __proto__ key.
    const body = `{
      "title": "Order laptops",
      "team": "finance",
      "id": "00000000-0000-4000-8000-000000000000",
      "status": "done",
      "createdAt": "1999-01-01T00:00:00.000Z",
      "__proto__": { "status": "done", "polluted": true },
      "constructor": { "prototype": { "polluted": true } }
    }`;
    expect(body).toContain('"__proto__"');
    const res = await post(body);
    expect(res.status).toBe(201);
    const { request } = RequestResponse.parse(await res.json());
    expect(request.status).toBe("open");
    expect(request.id).not.toBe("00000000-0000-4000-8000-000000000000");
    expect(request.createdAt).not.toMatch(/^1999/);
    // Nothing leaked onto every object in the process.
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(({} as Record<string, unknown>).status).toBeUndefined();
  });

  it("files 200 concurrent requests with unique ids, newest first, none lost", async () => {
    const titles = Array.from({ length: 200 }, (_, i) => `Request ${i}`);
    const answers = await Promise.all(
      titles.map((title, i) =>
        // Every 5th is junk, interleaved with the real ones.
        post(
          i % 5 === 0
            ? "{oops"
            : JSON.stringify({ title, team: "support", priority: "low" }),
        ),
      ),
    );
    const created = answers.filter((res) => res.status === 201);
    expect(created).toHaveLength(160);
    expect(answers.filter((res) => res.status === 400)).toHaveLength(40);

    const { requests } = await list();
    expect(requests).toHaveLength(160);
    expect(new Set(requests.map((r) => r.id)).size).toBe(160);
    const times = requests.map((r) => r.createdAt);
    expect(times).toEqual([...times].sort().reverse());
  });
});
