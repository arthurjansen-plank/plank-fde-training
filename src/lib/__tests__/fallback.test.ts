import { APICallError, generateText, streamText } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it, vi } from "vitest";

import { chain, down, isSimulatedOutage, isTransient } from "@/lib/fallback";

const USAGE = {
  inputTokens: {
    total: 1,
    noCache: 1,
    cacheRead: undefined,
    cacheWrite: undefined,
  },
  outputTokens: { total: 1, text: 1, reasoning: undefined },
};

const fails = (statusCode: number, isRetryable: boolean) =>
  new APICallError({
    message: `status ${statusCode}`,
    url: "https://example.test",
    requestBodyValues: {},
    statusCode,
    isRetryable,
  });

const answers = (text: string) =>
  new MockLanguageModelV4({
    doGenerate: vi.fn(async () => ({
      content: [{ type: "text" as const, text }],
      finishReason: { unified: "stop" as const, raw: undefined },
      usage: USAGE,
      warnings: [],
    })),
    doStream: vi.fn(async () => ({
      stream: new ReadableStream({
        start(controller) {
          controller.enqueue({ type: "text-start", id: "1" });
          controller.enqueue({ type: "text-delta", id: "1", delta: text });
          controller.enqueue({ type: "text-end", id: "1" });
          controller.enqueue({
            type: "finish",
            finishReason: { unified: "stop", raw: undefined },
            usage: USAGE,
          });
          controller.close();
        },
      }),
    })),
  });

const breaks = (error: Error) =>
  new MockLanguageModelV4({
    doGenerate: vi.fn(async () => {
      throw error;
    }),
    doStream: vi.fn(async () => {
      throw error;
    }),
  });

describe("chain", () => {
  it("falls back on a 503 and on a 429", async () => {
    for (const status of [503, 429]) {
      const { text } = await generateText({
        model: chain([breaks(fails(status, true)), answers("from b")]),
        prompt: "hi",
        maxRetries: 0,
      });
      expect(text).toBe("from b");
    }
  });

  it("doesn't fall back on a 400", async () => {
    const b = answers("from b");
    await expect(
      generateText({
        model: chain([breaks(fails(400, false)), b]),
        prompt: "hi",
        maxRetries: 0,
      }),
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(b.doGenerateCalls).toHaveLength(0);
  });

  it("falls back a stream before it starts", async () => {
    const result = streamText({
      model: chain([breaks(fails(503, true)), answers("from b")]),
      prompt: "hi",
      maxRetries: 0,
    });
    expect(await result.text).toBe("from b");
  });

  it("throws the last model's error when every model fails", async () => {
    await expect(
      generateText({
        model: chain([breaks(fails(503, true)), breaks(fails(429, true))]),
        prompt: "hi",
        maxRetries: 0,
      }),
    ).rejects.toMatchObject({ statusCode: 429 });
  });

  it("returns a list of one model as it is", () => {
    const a = answers("a");
    expect(chain([a])).toBe(a);
  });
});

describe("down", () => {
  it("fails before the model, with a 503 the chain falls back on", async () => {
    const model = answers("never");
    const spy = vi.spyOn(model, "doGenerate");
    const error = await generateText({
      model: down(model),
      prompt: "hi",
      maxRetries: 0,
    }).catch((e: unknown) => e);
    expect(isSimulatedOutage(error)).toBe(true);
    expect(isTransient(error)).toBe(true);
    expect(spy).not.toHaveBeenCalled();

    const { text } = await generateText({
      model: chain([down(answers("never")), answers("from the next")]),
      prompt: "hi",
      maxRetries: 0,
    });
    expect(text).toBe("from the next");
  });
});
