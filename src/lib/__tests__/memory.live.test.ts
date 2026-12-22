import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

import { extractMemories, listMemories } from "../memory";
import { aiModel } from "@/lib/routing";
import { type ReplyCost } from "../web-chat";

// Memory on the real API, as smoke tests: run with npm run test:live, never
// npm test. The memories live in the in-memory Postgres of the live suite.

const MODEL = "claude-haiku-5-5";

// after() runs once the response is sent; here the test runs it.
const pending = vi.hoisted(() => [] as (() => Promise<void> | void)[]);
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: (work: () => Promise<void> | void) => {
    pending.push(work);
  },
}));

describe("memory on the real API", () => {
  it(`${MODEL} extracts at least one fact about the person`, async () => {
    const costs: ReplyCost[] = [];
    const found = await extractMemories(
      aiModel("anthropic", MODEL),
      {
        user: "I'm on the Finance team and I want short answers, please. How do I file an expense?",
        assistant:
          "Open /requests/new, pick Finance, and attach the receipt. Finance answers within 2 days.",
      },
      [],
      { onCost: (cost) => costs.push(cost) },
    );
    console.info("facts:", JSON.stringify(found), "cost:", costs[0]?.dollars);
    expect(found.length).toBeGreaterThanOrEqual(1);
    expect(found.map((f) => f.text).join(" ")).toMatch(/finance|short/i);
  });

  it("the chat route stores at least one memory after a real reply", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    const { POST } = await import("@/app/api/chat/route");
    const visitor = crypto.randomUUID();
    const request = new NextRequest("http://localhost/api/chat", {
      method: "POST",
      body: JSON.stringify({
        id: "live-memory",
        messages: [
          {
            id: "m1",
            role: "user",
            parts: [
              {
                type: "text",
                text: "I work on the Operations team. Please keep your answers to one sentence. Who handles laptop requests?",
              },
            ],
          },
        ],
      }),
    });
    request.cookies.set("visitor", visitor);
    const res = await POST(request);
    expect(res.status).toBe(200);
    await res.text();
    for (const work of pending.splice(0)) await work();

    const memories = await listMemories(visitor);
    console.info("stored:", JSON.stringify(memories.map((m) => m.text)));
    expect(memories.length).toBeGreaterThanOrEqual(1);
  });
});
