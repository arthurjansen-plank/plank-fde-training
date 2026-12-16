import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { GET } from "../route";

// The engine reads GET /api/inngest to learn which functions the app serves.
// The count grows as each workflow is added: the approval workflow, its
// failure handler and the reminders make 3.
describe("GET /api/inngest", () => {
  it("answers 200 and tells the engine how many functions the app serves", async () => {
    const res = await GET(new NextRequest("http://localhost/api/inngest"), {
      params: Promise.resolve({}),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ function_count: 0, mode: "dev" });
  });
});
