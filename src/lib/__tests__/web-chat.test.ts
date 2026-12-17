import type { UIMessage } from "ai";
import { afterEach, describe, expect, it, vi } from "vitest";

import { signedIn } from "@/test/ant-login";
import { mockModel, readUIStream } from "@/test/mock-model";

import { SYSTEM_PROMPT } from "../system-prompt";
import { tool } from "../tool";
import { calculator } from "../tools";
import {
  chatModelId,
  chatTools,
  MAX_STEPS,
  publicTools,
  type ReplyCost,
  type ReplyEnd,
  smallModelId,
  withoutPastReasoning,
  streamChat,
  validateChatMessages,
} from "../web-chat";
import { z } from "zod";

const question: UIMessage[] = [
  {
    id: "m1",
    role: "user",
    parts: [{ type: "text", text: "What is 1234 * 5678?" }],
  },
];

describe("chatModelId", () => {
  it("uses the provider's default model, the first in its Day 6 list", () => {
    expect(chatModelId({ provider: "anthropic", model: undefined })).toBe(
      "claude-haiku-5-5",
    );
    expect(chatModelId({ provider: "openai", model: undefined })).toBe(
      "gpt-5.4-mini",
    );
  });

  it("uses CHAT_MODEL when it is set", () => {
    expect(
      chatModelId({ provider: "anthropic", model: "claude-haiku-5-5" }),
    ).toBe("claude-haiku-5-5");
  });

  it("refuses a CHAT_MODEL the provider doesn't list, naming the choices", () => {
    expect(() =>
      chatModelId({ provider: "anthropic", model: "gpt-5.4-mini" }),
    ).toThrow(/not on the anthropic list.*claude-haiku-5-5/);
    expect(() =>
      chatModelId({ provider: "openai", model: "gpt-5.4-typo" }),
    ).toThrow("gpt-5.4-nano");
  });
});

describe("smallModelId", () => {
  it("is the cheapest model on each provider's list", () => {
    expect(smallModelId("anthropic")).toBe("claude-haiku-5-5");
    expect(smallModelId("openai")).toBe("gpt-5.4-nano");
  });
});

describe("streamChat notes and the reply's end", () => {
  it("sends the notes after the system prompt, skipping empty ones", async () => {
    const model = mockModel({ text: "Short." });
    await readUIStream(
      await streamChat({
        messages: question,
        model,
        tools: {},
        notes: ["", "WHAT YOU REMEMBER: short answers."],
        onCost: () => {},
      }),
    );
    // The prompt first, marked for Anthropic's cache; what changes after it.
    const system = model.doStreamCalls[0].prompt.filter(
      (message) => message.role === "system",
    );
    expect(system).toMatchObject([
      {
        content: SYSTEM_PROMPT,
        providerOptions: { anthropic: { cacheControl: { type: "ephemeral" } } },
      },
      { content: "WHAT YOU REMEMBER: short answers." },
    ]);
    expect(system[1].providerOptions).toBeUndefined();
  });

  it("sends one system message when there is nothing to note", async () => {
    const model = mockModel({ text: "Short." });
    await readUIStream(
      await streamChat({
        messages: question,
        model,
        tools: {},
        system: "Be brief.",
        notes: ["", ""],
        onCost: () => {},
      }),
    );
    expect(
      model.doStreamCalls[0].prompt.filter((m) => m.role === "system"),
    ).toMatchObject([{ content: "Be brief." }]);
  });

  it("hands over the finished reply when the stream ends", async () => {
    const ends: ReplyEnd[] = [];
    await readUIStream(
      await streamChat({
        messages: question,
        model: mockModel({ text: "All done." }),
        tools: {},
        onReplyEnd: (end) => ends.push(end),
        onCost: () => {},
      }),
    );
    expect(ends).toHaveLength(1);
    expect(ends[0].aborted).toBe(false);
    expect(ends[0].reply.role).toBe("assistant");
    expect(JSON.stringify(ends[0].reply.parts)).toContain("All done.");
  });
});

describe("withoutPastReasoning", () => {
  const signed = {
    type: "reasoning" as const,
    text: "",
    state: "done" as const,
    providerMetadata: { anthropic: { signature: "sig-from-turn-1" } },
  };
  const history: UIMessage[] = [
    question[0],
    {
      id: "a1",
      role: "assistant",
      parts: [{ type: "step-start" }, signed, { type: "text", text: "Hi." }],
    },
    { id: "q2", role: "user", parts: [{ type: "text", text: "And then?" }] },
  ];

  it("drops every past reasoning part and keeps the rest", () => {
    const cleaned = withoutPastReasoning(history);
    expect(cleaned[1].parts.map((p) => p.type)).toEqual(["step-start", "text"]);
    expect(cleaned[0]).toBe(history[0]);
    expect(cleaned[2]).toBe(history[2]);
  });

  it("never sends an old thinking block to the model", async () => {
    const model = mockModel({ text: "Sure." });
    await readUIStream(
      await streamChat({
        messages: history,
        model,
        tools: {},
        onCost: () => {},
      }),
    );
    const sent = JSON.stringify(model.doStreamCalls[0].prompt);
    expect(sent).not.toContain("sig-from-turn-1");
    expect(sent).not.toContain('"type":"reasoning"');
    expect(sent).toContain("Hi.");
  });
});

describe("chatTools", () => {
  it("maps the registry by name, with each tool's description", () => {
    const tools = chatTools([calculator]);
    expect(Object.keys(tools)).toEqual(["calculator"]);
    expect(tools.calculator.description).toBe(calculator.description);
  });
});

describe("streamChat", () => {
  it("streams a calculator call, its result, then the answer", async () => {
    const model = mockModel(
      { tool: "calculator", input: { expression: "1234 * 5678" } },
      { text: "It is **7,006,652**." },
    );
    const response = await streamChat({
      messages: question,
      model,
      tools: chatTools([calculator]),
    });
    expect(response.headers.get("content-type")).toContain("text/event-stream");

    const parts = await readUIStream(response);
    const types = parts.map((p) => p.type);
    expect(types[0]).toBe("start");
    expect(types.at(-1)).toBe("finish");
    expect(parts).toContainEqual(
      expect.objectContaining({
        type: "tool-input-available",
        toolName: "calculator",
        input: { expression: "1234 * 5678" },
      }),
    );
    expect(parts).toContainEqual(
      expect.objectContaining({
        type: "tool-output-available",
        output: "1234 * 5678 = 7006652",
      }),
    );
    // The tool's result comes before the answer's first word.
    expect(types.indexOf("tool-output-available")).toBeLessThan(
      types.indexOf("text-delta"),
    );
    const text = parts
      .filter((p) => p.type === "text-delta")
      .map((p) => p.delta)
      .join("");
    expect(text).toBe("It is **7,006,652**.");

    // Two model calls: the tool call, then the answer with its result.
    expect(model.doStreamCalls).toHaveLength(2);
    const [first] = model.doStreamCalls;
    expect(first.prompt[0]).toMatchObject({
      role: "system",
      content: SYSTEM_PROMPT,
    });
    expect(first.tools?.map((t) => t.name)).toEqual(["calculator"]);
  });

  it("sends a failing tool back as an error result, and keeps going", async () => {
    const broken = tool({
      name: "broken",
      description: "Always fails.",
      input: z.object({}),
      run() {
        throw new Error("The service is down.");
      },
    });
    const model = mockModel(
      { tool: "broken", input: {} },
      { text: "The tool failed." },
    );
    const parts = await readUIStream(
      await streamChat({
        messages: question,
        model,
        tools: chatTools([broken]),
      }),
    );
    expect(parts).toContainEqual(
      expect.objectContaining({
        type: "tool-output-error",
        errorText: expect.stringContaining("The service is down."),
      }),
    );
    expect(model.doStreamCalls).toHaveLength(2);
  });

  it(`stops after ${MAX_STEPS} model calls`, async () => {
    const model = mockModel({
      tool: "calculator",
      input: { expression: "1 + 1" },
    });
    await readUIStream(
      await streamChat({
        messages: question,
        model,
        tools: chatTools([calculator]),
      }),
    );
    expect(model.doStreamCalls).toHaveLength(MAX_STEPS);
  });
});

describe("validateChatMessages", () => {
  it("accepts useChat's messages and refuses one without parts", async () => {
    const tools = chatTools([calculator]);
    expect((await validateChatMessages(question, tools)).success).toBe(true);
    const missing = await validateChatMessages(
      [{ id: "m1", role: "user" }],
      tools,
    );
    expect(missing.success).toBe(false);
  });
});

describe("chatModel() sign-in", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  // config is read once, when the module loads: load a fresh copy each time.
  async function sentHeaders(vars: Record<string, string>): Promise<Headers> {
    for (const [name, value] of Object.entries(vars)) vi.stubEnv(name, value);
    vi.resetModules();
    const { chatModel: model, streamChat: stream } =
      await import("../web-chat");
    const headers: Headers[] = [];
    const fetchMock = vi.fn<typeof fetch>(async (_url, init) => {
      headers.push(new Headers(init?.headers));
      return new Response("{}", { status: 401 });
    });
    await readUIStream(
      await stream({
        messages: question,
        model: model(
          { provider: "anthropic", model: "claude-haiku-5-5" },
          { fetch: fetchMock },
        ),
        tools: {},
      }),
    );
    expect(fetchMock).toHaveBeenCalled();
    return headers[0];
  }

  it("sends ANTHROPIC_API_KEY when it is set", async () => {
    const headers = await sentHeaders({
      ANTHROPIC_API_KEY: "sk-ant-test-key",
      ANTHROPIC_AUTH: "",
      ANTHROPIC_CONFIG_DIR: signedIn(),
    });
    expect(headers.get("x-api-key")).toBe("sk-ant-test-key");
    expect(headers.has("authorization")).toBe(false);
  });

  it("sends the ant auth login token with no key, or with ANTHROPIC_AUTH=login", async () => {
    for (const vars of [
      { ANTHROPIC_API_KEY: "", ANTHROPIC_AUTH: "" },
      { ANTHROPIC_API_KEY: "sk-ant-ignored", ANTHROPIC_AUTH: "login" },
    ]) {
      const headers = await sentHeaders({
        ...vars,
        ANTHROPIC_CONFIG_DIR: signedIn(),
      });
      expect(headers.get("authorization")).toBe(
        "Bearer token-from-the-browser",
      );
      expect(headers.has("x-api-key")).toBe(false);
    }
  });
});

describe("what a public reply may cost", () => {
  const say = (id: string, role: "user" | "assistant"): UIMessage => ({
    id,
    role,
    parts: [{ type: "text", text: id }],
  });

  it("keeps save_note off the public tools", () => {
    const names = publicTools().map((t) => t.name);
    expect(names).not.toContain("save_note");
    expect(names).toContain("calculator");
    expect(Object.keys(chatTools())).not.toContain("save_note");
  });

  it("caps the reply's tokens, sends the history it is given and reports the cost", async () => {
    const model = mockModel({ text: "Hi." });
    const costs: ReplyCost[] = [];
    const messages = Array.from({ length: 30 }, (_, i) =>
      say(`m${i}`, i % 2 === 0 ? "user" : "assistant"),
    );
    await readUIStream(
      await streamChat({
        messages,
        conversationId: "c1",
        model,
        limits: { maxOutputTokens: 123 },
        onCost: (cost) => costs.push(cost),
      }),
    );
    const call = model.doStreamCalls[0];
    expect(call.maxOutputTokens).toBe(123);
    // Fitting the history is compact()'s job, before streamChat.
    expect(call.prompt.filter((m) => m.role !== "system")).toHaveLength(30);
    expect(costs).toEqual([
      {
        conversationId: "c1",
        model: model.modelId,
        inputTokens: 10,
        outputTokens: 5,
        dollars: undefined,
      },
    ]);
  });
});
