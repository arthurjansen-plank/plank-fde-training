import type Anthropic from "@anthropic-ai/sdk";
import type OpenAI from "openai";
import { describe, expect, it, vi } from "vitest";

import {
  anthropic,
  DEFAULT_MAX_TOKENS,
  openai,
  type Completion,
  type StreamEvents,
  type ToolCall,
} from "./providers";

// Each SDK runs for real over a fake fetch that answers with a Server-Sent
// Events stream written from the SDK's own event types, so the tests see the
// exact request body and the SDK's own parsing, with no network.

function sse(events: { type: string }[]): Response {
  const body = events
    .map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`)
    .join("");
  return new Response(body, {
    headers: { "content-type": "text/event-stream" },
  });
}

// A fake fetch that answers with the given responses in turn, and records
// every request body.
function fakeFetch(...responses: Response[]) {
  const bodies: Record<string, unknown>[] = [];
  const fetchMock = vi.fn<typeof fetch>(async (_input, init) => {
    bodies.push(JSON.parse(String(init?.body)));
    const next = responses.shift();
    if (!next) throw new Error("No more fake responses");
    return next;
  });
  return { fetch: fetchMock, bodies };
}

const completion: Completion = {
  model: "test-model",
  system: "Answer in one word.",
  messages: [
    { role: "user", content: "Hi" },
    { role: "assistant", content: "Hello" },
    { role: "user", content: "What color is the sky?" },
  ],
};

async function collect(
  stream: (c: Completion, events: StreamEvents) => Promise<unknown>,
  c: Completion = completion,
) {
  const pieces: string[] = [];
  const calls: ToolCall[] = [];
  const usage = await stream(c, {
    text: (text) => pieces.push(text),
    tool: (call) => calls.push(call),
  });
  return { pieces, calls, usage };
}

// ---------------------------------------------------------------- Anthropic

function anthropicEvents(texts: string[]): Anthropic.RawMessageStreamEvent[] {
  return [
    {
      type: "message_start",
      message: {
        id: "msg_1",
        type: "message",
        role: "assistant",
        model: "test-model",
        content: [],
        stop_reason: null,
        stop_sequence: null,
        stop_details: null,
        container: null,
        // The output count here is a placeholder; message_delta has the real one.
        usage: {
          input_tokens: 25,
          output_tokens: 1,
          cache_creation_input_tokens: 0,
          cache_read_input_tokens: 0,
          cache_creation: null,
          server_tool_use: null,
          service_tier: null,
          inference_geo: null,
        },
      } as unknown as Anthropic.Message,
    },
    {
      type: "content_block_start",
      index: 0,
      content_block: { type: "text", text: "", citations: null },
    },
    ...texts.map((text): Anthropic.RawMessageStreamEvent => ({
      type: "content_block_delta",
      index: 0,
      delta: { type: "text_delta", text },
    })),
    { type: "content_block_stop", index: 0 },
    {
      type: "message_delta",
      delta: { stop_reason: "end_turn", stop_sequence: null },
      usage: { output_tokens: 7 },
    } as unknown as Anthropic.RawMessageStreamEvent,
    { type: "message_stop" },
  ];
}

describe("anthropic()", () => {
  it("streams the text deltas in order and takes the usage from the final events", async () => {
    const { fetch } = fakeFetch(sse(anthropicEvents(["Bl", "u", "e."])));
    const provider = anthropic({ apiKey: "test-key", fetch });
    const { pieces, usage } = await collect(provider.stream);
    expect(pieces).toEqual(["Bl", "u", "e."]);
    expect(usage).toEqual({ inputTokens: 25, outputTokens: 7 });
  });

  it("sends the model, system prompt, messages, max_tokens and effort", async () => {
    const { fetch, bodies } = fakeFetch(sse(anthropicEvents(["ok"])));
    const provider = anthropic({ apiKey: "test-key", fetch });
    await collect(provider.stream, {
      ...completion,
      maxTokens: 300,
      effort: "low",
    });
    expect(String(fetch.mock.calls[0][0])).toBe(
      "https://api.anthropic.com/v1/messages",
    );
    expect(bodies[0]).toEqual({
      model: "test-model",
      max_tokens: 300,
      system: "Answer in one word.",
      messages: completion.messages,
      output_config: { effort: "low" },
      stream: true,
    });
  });

  it("leaves out effort when not set, and caps the reply at the default", async () => {
    const { fetch, bodies } = fakeFetch(sse(anthropicEvents(["ok"])));
    await collect(anthropic({ apiKey: "k", fetch }).stream);
    expect(bodies[0].max_tokens).toBe(DEFAULT_MAX_TOKENS);
    expect(bodies[0]).not.toHaveProperty("output_config");
  });

  it("refuses a temperature before calling the API: Claude models reject it", async () => {
    const { fetch } = fakeFetch();
    const provider = anthropic({ apiKey: "k", fetch });
    await expect(
      provider.stream({ ...completion, temperature: 0.7 }, { text: () => {} }),
    ).rejects.toThrow(/temperature/);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("retries a rate limit (429), then streams the reply", async () => {
    const limited = new Response(
      JSON.stringify({
        type: "error",
        error: { type: "rate_limit_error", message: "slow down" },
      }),
      { status: 429, headers: { "retry-after-ms": "1" } },
    );
    const { fetch } = fakeFetch(limited, sse(anthropicEvents(["ok"])));
    const { pieces } = await collect(anthropic({ apiKey: "k", fetch }).stream);
    expect(pieces).toEqual(["ok"]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("lists its models with prices, the default first", () => {
    const { models } = anthropic({ apiKey: "k" });
    expect(models[0].id).toBe("claude-opus-5-5");
    expect(models.map((m) => m.id)).toContain("claude-haiku-5-5");
    for (const model of models) {
      expect(model.inputPerMillion).toBeGreaterThan(0);
      expect(model.outputPerMillion).toBeGreaterThan(model.inputPerMillion);
    }
  });
});

// ------------------------------------------------------------------- OpenAI

function openaiEvents(
  texts: string[],
  usage = { input_tokens: 31, output_tokens: 9 },
): OpenAI.Responses.ResponseStreamEvent[] {
  const response = (status: string, withUsage: boolean) =>
    ({
      id: "resp_1",
      object: "response",
      status,
      model: "test-model",
      output: [],
      ...(withUsage && { usage }),
    }) as unknown as OpenAI.Responses.Response;
  return [
    {
      type: "response.created",
      sequence_number: 0,
      response: response("in_progress", false),
    },
    ...texts.map(
      (delta, i): OpenAI.Responses.ResponseStreamEvent =>
        ({
          type: "response.output_text.delta",
          sequence_number: i + 1,
          item_id: "msg_1",
          output_index: 0,
          content_index: 0,
          delta,
          logprobs: [],
        }) as OpenAI.Responses.ResponseTextDeltaEvent,
    ),
    {
      type: "response.completed",
      sequence_number: texts.length + 1,
      response: response("completed", true),
    },
  ];
}

describe("openai()", () => {
  it("streams the text deltas in order and takes the usage from the completed response", async () => {
    const { fetch } = fakeFetch(sse(openaiEvents(["Bl", "u", "e."])));
    const { pieces, usage } = await collect(
      openai({ apiKey: "test-key", fetch }).stream,
    );
    expect(pieces).toEqual(["Bl", "u", "e."]);
    expect(usage).toEqual({ inputTokens: 31, outputTokens: 9 });
  });

  it("sends instructions, input, max_output_tokens, effort and temperature", async () => {
    const { fetch, bodies } = fakeFetch(sse(openaiEvents(["ok"])));
    await collect(openai({ apiKey: "k", fetch }).stream, {
      ...completion,
      maxTokens: 200,
      effort: "medium",
      temperature: 0.2,
    });
    expect(String(fetch.mock.calls[0][0])).toBe(
      "https://api.openai.com/v1/responses",
    );
    expect(bodies[0]).toEqual({
      model: "test-model",
      instructions: "Answer in one word.",
      input: completion.messages,
      max_output_tokens: 200,
      reasoning: { effort: "medium" },
      temperature: 0.2,
      store: false,
      stream: true,
    });
  });

  it("leaves out effort and temperature when not set", async () => {
    const { fetch, bodies } = fakeFetch(sse(openaiEvents(["ok"])));
    await collect(openai({ apiKey: "k", fetch }).stream);
    expect(bodies[0].max_output_tokens).toBe(DEFAULT_MAX_TOKENS);
    expect(bodies[0]).not.toHaveProperty("reasoning");
    expect(bodies[0]).not.toHaveProperty("temperature");
  });

  it("fails clearly when the stream ends without a completed response", async () => {
    const events = openaiEvents(["half"]).slice(0, -1);
    const { fetch } = fakeFetch(sse(events));
    await expect(
      openai({ apiKey: "k", fetch }).stream(completion, { text: () => {} }),
    ).rejects.toThrow(/ended before the reply completed/);
  });

  it("retries a rate limit (429), then streams the reply", async () => {
    const limited = new Response(
      JSON.stringify({ error: { message: "slow down", type: "rate_limit" } }),
      { status: 429, headers: { "retry-after-ms": "1" } },
    );
    const { fetch } = fakeFetch(limited, sse(openaiEvents(["ok"])));
    const { pieces } = await collect(openai({ apiKey: "k", fetch }).stream);
    expect(pieces).toEqual(["ok"]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("lists its models without a key, and says which key is missing on the first call", async () => {
    const { fetch } = fakeFetch();
    const provider = openai({ fetch }); // no OPENAI_API_KEY in tests
    expect(provider.models.length).toBeGreaterThan(0);
    await expect(
      provider.stream(completion, { text: () => {} }),
    ).rejects.toThrow("OPENAI_API_KEY is not set");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("lists its models with prices, the default first", () => {
    const { models } = openai({ apiKey: "k" });
    expect(models[0].id).toBe("gpt-5.4-mini");
    for (const model of models) {
      expect(model.outputPerMillion).toBeGreaterThan(model.inputPerMillion);
    }
  });
});
