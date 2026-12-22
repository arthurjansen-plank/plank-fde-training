import { NextRequest } from "next/server";
import { APICallError } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { MODEL_UNREACHABLE } from "@/lib/chat-ui";

import { query } from "@/lib/db";
import { listMemories, remember } from "@/lib/memory";
import { addVersion, setShares, SYSTEM } from "@/lib/prompts";
import {
  mockModel,
  mockObjectModel,
  mockTextModel,
  readUIStream,
} from "@/test/mock-model";

import { maxDuration, POST } from "../route";
import { ErrorResponse, RateLimitResponse } from "../types";

// The route builds its model with the Anthropic adapter; here the adapter
// returns a scripted model, so no request leaves the test.
const model = vi.hoisted(() => ({ current: undefined as unknown }));
vi.mock("@ai-sdk/anthropic", () => ({
  createAnthropic: () => () => model.current,
}));

// after() runs once the response is sent; here it collects the work, and a
// test decides when "after the response" is.
const pending = vi.hoisted(() => [] as (() => Promise<void> | void)[]);
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: (work: () => Promise<void> | void) => {
    pending.push(work);
  },
}));

async function runAfter() {
  for (const work of pending.splice(0)) await work();
}

const URL = "http://localhost/api/chat";

function post(body: unknown): NextRequest {
  return new NextRequest(URL, {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const message = {
  id: "m1",
  role: "user",
  parts: [{ type: "text", text: "What is 1234 * 5678?" }],
};

describe("POST /api/chat", () => {
  it("streams a UI message stream with the tool call and the answer", async () => {
    model.current = mockModel(
      { tool: "calculator", input: { expression: "1234 * 5678" } },
      { text: "7,006,652." },
    );
    const res = await POST(post({ id: "chat-1", messages: [message] }));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    const types = (await readUIStream(res)).map((p) => p.type);
    expect(types).toEqual(
      expect.arrayContaining([
        "start",
        "tool-input-available",
        "tool-output-available",
        "text-delta",
        "finish",
      ]),
    );
  });

  it("answers 400 to a body without an id", async () => {
    const res = await POST(post({ messages: [message] }));
    expect(res.status).toBe(400);
    const body = ErrorResponse.parse(await res.json());
    expect(body.issues[0].path).toEqual(["id"]);
  });

  it("answers 400 to a message without parts", async () => {
    const res = await POST(
      post({ id: "chat-1", messages: [{ id: "m1", role: "user" }] }),
    );
    expect(res.status).toBe(400);
    const body = ErrorResponse.parse(await res.json());
    expect(body.issues[0].path).toEqual(["messages"]);
  });

  it("answers 400 to broken JSON and to no messages", async () => {
    expect((await POST(post("{not json"))).status).toBe(400);
    expect((await POST(post({ id: "chat-1", messages: [] }))).status).toBe(400);
  });
});

describe("POST /api/chat rate limit", () => {
  it("answers 429 with Retry-After once a visitor asks too often", async () => {
    model.current = mockModel({ text: "Hi." });
    const ask = () => {
      const request = post({ id: "chat-limit", messages: [message] });
      request.cookies.set("visitor", "0c1d2e3f-0000-4000-8000-00000000c4a7");
      return POST(request);
    };
    for (let i = 0; i < 20; i++) {
      const res = await ask();
      expect(res.status).toBe(200);
      await res.text();
    }
    const res = await ask();
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(RateLimitResponse.parse(await res.json()).error).toBe(
      "Too many requests",
    );
  });
});

describe("POST /api/chat size limits", () => {
  it("answers 413 for a body over 200 KB", async () => {
    const huge = {
      ...message,
      parts: [{ type: "text", text: "x".repeat(210_000) }],
    };
    const res = await POST(post({ id: "chat-size", messages: [huge] }));
    expect(res.status).toBe(413);
    expect(ErrorResponse.parse(await res.json()).error).toBe(
      "Request too large",
    );
  });

  it("stops reading a body with no Content-Length once it passes 200 KB", async () => {
    let sent = 0;
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += 1;
        controller.enqueue(new Uint8Array(64_000).fill(32));
      },
    });
    const request = new NextRequest(URL, {
      method: "POST",
      body: endless,
      duplex: "half",
    });
    const res = await POST(request);
    expect(res.status).toBe(413);
    expect(sent).toBeLessThan(10);
  });

  it("answers 400 for a question over 4,000 characters", async () => {
    const long = {
      ...message,
      parts: [{ type: "text", text: "x".repeat(4_001) }],
    };
    const res = await POST(post({ id: "chat-size", messages: [long] }));
    expect(res.status).toBe(400);
    expect(ErrorResponse.parse(await res.json()).issues[0].path).toEqual([
      "messages",
    ]);
  });
});

describe("route config", () => {
  it("gives a tool loop up to 60 seconds on Vercel", () => {
    expect(maxDuration).toBe(60);
  });
});

describe("POST /api/chat memory", () => {
  const VISITOR = "5b7e9c1a-0000-4000-8000-00000000a11c";

  beforeEach(() => {
    pending.length = 0;
  });

  // One scripted model for both jobs: it streams the chat reply, and answers
  // the small model's extraction (generateText) with one fact.
  function chatAndMemoryModel(reply: string, fact: string) {
    const chat = mockModel({ text: reply });
    const memory = mockObjectModel({
      memories: [{ kind: "preference", text: fact }],
    });
    return Object.assign(chat, {
      doGenerate: memory.doGenerate.bind(memory),
      doGenerateCalls: memory.doGenerateCalls,
    });
  }

  function ask(text: string, visitor?: string) {
    const request = post({
      id: `chat-${crypto.randomUUID()}`,
      messages: [{ id: "m1", role: "user", parts: [{ type: "text", text }] }],
    });
    if (visitor) request.cookies.set("visitor", visitor);
    return POST(request);
  }

  it("puts what it remembers in the instructions, then learns from the reply", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    await remember(VISITOR, {
      kind: "entity",
      text: "The person works on the Finance team.",
    });
    const current = chatAndMemoryModel(
      "Done.",
      "The person wants short answers.",
    );
    model.current = current;

    const res = await ask("Keep it short from now on, please.", VISITOR);
    await res.text();
    const system = JSON.stringify(current.doStreamCalls[0].prompt[1]);
    expect(system).toContain("The person works on the Finance team.");

    // Nothing is learned until the response has been sent.
    expect(await listMemories(VISITOR)).toHaveLength(1);
    await runAfter();
    expect(current.doGenerateCalls).toHaveLength(1);
    expect(JSON.stringify(current.doGenerateCalls[0].prompt)).toContain(
      "Keep it short from now on",
    );
    expect((await listMemories(VISITOR)).map((m) => m.text)).toEqual([
      "The person wants short answers.",
      "The person works on the Finance team.",
    ]);
  });

  // Every model down: the chain and the SDK's 2 retries all fail, so the
  // stream ends in the outage message, and there is nothing to learn from.
  it("says the model can't be reached, and learns nothing, when every model is down", async () => {
    const down = mockModel({ text: "never" });
    const fail = async () => {
      throw new APICallError({
        message: "overloaded",
        url: "https://api.anthropic.com/v1/messages",
        requestBodyValues: {},
        statusCode: 503,
        isRetryable: true,
      });
    };
    model.current = Object.assign(down, { doStream: fail, doGenerate: fail });

    const visitor = "5b7e9c1a-0000-4000-8000-00000000d0e5";
    const body = await (await ask("Hello?", visitor)).text();
    expect(body).toContain(MODEL_UNREACHABLE);
    expect(body).not.toContain("overloaded");
    await runAfter();
    expect(await listMemories(visitor)).toEqual([]);
  }, 20_000);

  it("charges the reply and the learning to the visitor", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    model.current = chatAndMemoryModel("Done.", "The person is brief.");
    await query("DELETE FROM traces");
    await (await ask("Keep it short.", VISITOR)).text();
    await runAfter();
    expect(await query("SELECT tenant, name FROM traces ORDER BY seq")).toEqual(
      [
        { tenant: VISITOR, name: "chat" },
        { tenant: VISITOR, name: "memory" },
      ],
    );
  });

  it("answers with the live version of the prompt, and traces which", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    await addVersion(SYSTEM, "End with a source line.", "Sources");
    await setShares(SYSTEM, { 2: 100 });
    const current = chatAndMemoryModel("Done.", "The person is brief.");
    model.current = current;
    await query("DELETE FROM traces");
    await (await ask("Who approves a laptop?", VISITOR)).text();
    expect(current.doStreamCalls[0].prompt[0]).toMatchObject({
      role: "system",
      content: "End with a source line.",
    });
    expect(await query("SELECT name, prompt FROM traces")).toEqual([
      { name: "chat", prompt: "workbot/system@2" },
    ]);
    await setShares(SYSTEM, { 1: 100 });
  });

  it("without the visitor cookie, reads and stores nothing", async () => {
    const current = chatAndMemoryModel("Hi.", "The person said hi.");
    model.current = current;
    const res = await ask("Hello");
    expect(res.status).toBe(200);
    await res.text();
    expect(pending).toHaveLength(0);
    expect(JSON.stringify(current.doStreamCalls[0].prompt)).not.toContain(
      "REMEMBER",
    );
  });
});

describe("POST /api/chat context budget", () => {
  it("sends the first and newest messages, and a summary of the middle", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    const chat = mockModel({ text: "Your laptop request is with Operations." });
    const summarizer = mockTextModel(
      "The person read three long policy pages about laptops.",
    );
    model.current = Object.assign(chat, {
      doGenerate: summarizer.doGenerate.bind(summarizer),
      doGenerateCalls: summarizer.doGenerateCalls,
    });
    const text = (id: string, role: string, body: string) => ({
      id,
      role,
      parts: [{ type: "text", text: body }],
    });
    const res = await POST(
      post({
        id: "chat-long",
        messages: [
          text("m1", "user", "I need a new laptop for the Finance team."),
          text("m2", "assistant", `Policy page one. ${"a".repeat(12_000)}`),
          text("m3", "user", "And the second page?"),
          text("m4", "assistant", `Policy page two. ${"b".repeat(12_000)}`),
          text("m5", "user", "What did I ask for at the start?"),
        ],
      }),
    );
    expect(res.status).toBe(200);
    await res.text();

    const prompt = chat.doStreamCalls[0].prompt;
    const sent = JSON.stringify(prompt.filter((m) => m.role !== "system"));
    expect(sent).toContain("I need a new laptop");
    expect(sent).toContain("What did I ask for at the start?");
    expect(sent).not.toContain("Policy page one.");
    expect(JSON.stringify(prompt[1])).toContain("Earlier in this conversation");
    expect(JSON.stringify(prompt[1])).toContain("three long policy pages");
    expect(JSON.stringify(summarizer.doGenerateCalls[0].prompt)).toContain(
      "Policy page one.",
    );
  });
});
