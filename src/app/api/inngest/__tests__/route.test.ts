import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { GET } from "../route";

// The engine reads GET /api/inngest to learn which functions the app serves.
// The approval workflow, its failure handler, the reminders and the watch make 4. Under the
// tests the client is in dev mode, so the engine's dev server can call it
// unsigned.
describe("GET /api/inngest", () => {
  it("answers 200 and tells the engine how many functions the app serves", async () => {
    const res = await GET(new NextRequest("http://localhost/api/inngest"), {
      params: Promise.resolve({}),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ function_count: 4, mode: "dev" });
  });
});
