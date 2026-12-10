import { convertToModelMessages, type UIMessage } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it, vi } from "vitest";

import {
  CHARS_PER_TOKEN,
  clipMessage,
  compact,
  fitContext,
  sizeOf,
  SUMMARY_RULES,
  summarize,
  summaryNote,
} from "@/lib/context";
import type { ReplyCost } from "@/lib/web-chat";
import { mockTextModel } from "@/test/mock-model";

const quiet = { onCost: () => {} };

// A message of about `tokens` tokens of text.
function say(id: string, role: "user" | "assistant", tokens = 10): UIMessage {
  const text = `${id} `.padEnd(tokens * CHARS_PER_TOKEN, "x");
  return { id, role, parts: [{ type: "text", text }] };
}

// An assistant message that read a page: the tool call and its long result.
function pageRead(id: string, chars: number): UIMessage {
  return {
    id,
    role: "assistant",
    parts: [
      {
        type: "tool-read_url",
        toolCallId: `call-${id}`,
        state: "output-available",
        input: { url: "https://example.com/policy" },
        output: { text: "p".repeat(chars) },
      },
      { type: "text", text: "Here is what the page says." },
    ],
  };
}

const ids = (messages: UIMessage[]) => messages.map((m) => m.id);

// The prompt a scripted model received, as one string.
const promptOf = (model: MockLanguageModelV4, call = 0) =>
  JSON.stringify(model.doGenerateCalls[call].prompt);

describe("sizeOf", () => {
  it("is about one token per 4 characters, plus a little per message", () => {
    const size = sizeOf(say("q1", "user", 100));
    expect(size).toBeGreaterThanOrEqual(100);
    expect(size).toBeLessThan(110);
  });

  it("counts a tool's input and its result, not only the text", () => {
    const small = sizeOf(pageRead("a1", 10));
    const large = sizeOf(pageRead("a2", 8_000));
    expect(large - small).toBeGreaterThanOrEqual(
      Math.floor((8_000 - 10) / CHARS_PER_TOKEN),
    );
    expect(small).toBeGreaterThan(
      sizeOf({
        id: "t",
        role: "assistant",
        parts: [{ type: "text", text: "Here is what the page says." }],
      }),
    );
  });
});

describe("fitContext", () => {
  const history = [
    say("q1", "user"),
    say("a1", "assistant"),
    say("q2", "user"),
    say("a2", "assistant"),
    say("q3", "user"),
    say("a3", "assistant"),
    say("q4", "user"),
  ];

  it("gives back a history within budget untouched", () => {
    const fitted = fitContext(history, 10_000);
    expect(fitted.kept).toBe(history);
    expect(fitted.dropped).toEqual([]);
  });

  it("over budget, keeps the first message and the newest that fit", () => {
    const budget = sizeOf(history[0]) + 3 * sizeOf(history[1]);
    const fitted = fitContext(history, budget);
    expect(fitted.kept[0].id).toBe("q1");
    expect(fitted.kept.at(-1)?.id).toBe("q4");
    expect(ids(fitted.kept)).toEqual(["q1", "q3", "a3", "q4"]);
    expect(ids(fitted.dropped)).toEqual(["a1", "q2", "a2"]);
    const used = fitted.kept.reduce((sum, m) => sum + sizeOf(m), 0);
    expect(used).toBeLessThanOrEqual(budget);
  });

  it("drops a large page read first, as the tokens it really costs", () => {
    const withPage = [
      say("q1", "user"),
      pageRead("a1", 8_000),
      say("q2", "user"),
      say("a2", "assistant"),
      say("q3", "user"),
    ];
    const fitted = fitContext(withPage, 500);
    expect(ids(fitted.dropped)).toEqual(["a1"]);
    expect(ids(fitted.kept)).toEqual(["q1", "q2", "a2", "q3"]);
  });

  it("cuts an oversized newest and first message so the whole fits", () => {
    const history = [
      say("q1", "user", 5_000),
      say("a1", "assistant"),
      say("q2", "user", 900),
    ];
    const fitted = fitContext(history, 400);
    expect(ids(fitted.kept)).toEqual(["q1", "a1", "q2"]);
    const [first, , newest] = fitted.kept;
    expect(sizeOf(first)).toBeLessThanOrEqual(100);
    expect(sizeOf(newest)).toBeLessThanOrEqual(200);
    expect(JSON.stringify(newest.parts)).toContain("[cut to fit");
    expect(JSON.stringify(newest.parts)).toContain("q2 xx");
    const used = fitted.kept.reduce((sum, m) => sum + sizeOf(m), 0);
    expect(used).toBeLessThanOrEqual(400);
  });

  it("cuts a single message over budget", () => {
    const fitted = fitContext([say("q1", "user", 2_000)], 300);
    expect(sizeOf(fitted.kept[0])).toBeLessThanOrEqual(300);
    expect(fitted.dropped).toEqual([]);
  });
});

describe("clipMessage", () => {
  it("leaves a message that fits as it is", () => {
    const message = say("q1", "user", 10);
    expect(clipMessage(message, 100)).toBe(message);
  });

  it("turns an oversized tool call into a clipped line of text", () => {
    const message: UIMessage = {
      id: "a1",
      role: "assistant",
      parts: [
        {
          type: "tool-read_url",
          toolCallId: "call-a1",
          state: "output-available",
          input: { url: `https://example.com/${"u".repeat(40_000)}` },
          output: { text: "short" },
        },
      ],
    };
    const clipped = clipMessage(message, 300);
    expect(sizeOf(clipped)).toBeLessThanOrEqual(300);
    expect(clipped.parts).toHaveLength(1);
    expect(clipped.parts[0]).toMatchObject({ type: "text" });
    const text = (clipped.parts[0] as { text: string }).text;
    expect(text.startsWith("[read_url ")).toBe(true);
    expect(text).toContain("[cut to fit");
  });

  it("gives the model a history it can read after clipping", async () => {
    // The newest message is a long page read, so it is clipped, not dropped.
    const fitted = fitContext(
      [say("q1", "user"), say("q2", "user"), pageRead("a1", 40_000)],
      600,
    );
    expect(ids(fitted.kept)).toEqual(["q1", "q2", "a1"]);
    const model = await convertToModelMessages(fitted.kept);
    expect(model.map((m) => m.role)).toEqual(["user", "user", "assistant"]);
    expect(JSON.stringify(model.at(-1))).toContain("[cut to fit");
  });

  it("leaves out a file that does not fit, and keeps the text", () => {
    const message: UIMessage = {
      id: "q1",
      role: "user",
      parts: [
        { type: "text", text: "Here is my screenshot." },
        {
          type: "file",
          mediaType: "image/png",
          url: `data:image/png;base64,${"A".repeat(40_000)}`,
        },
      ],
    };
    const clipped = clipMessage(message, 300);
    expect(sizeOf(clipped)).toBeLessThanOrEqual(300);
    expect(clipped.parts.map((p) => p.type)).toEqual(["text"]);
  });

  it("keeps a tool call that fits, and clips a long result as text", () => {
    const small = pageRead("a0", 20);
    expect(clipMessage(small, 10_000)).toBe(small);
    const clipped = clipMessage(pageRead("a1", 40_000), 500);
    expect(sizeOf(clipped)).toBeLessThanOrEqual(500);
    const [first] = clipped.parts;
    expect(first).toMatchObject({ type: "text" });
    expect((first as { text: string }).text).toContain(
      '[read_url {"url":"https://example.com/policy"}] → {"text":"ppp',
    );
    // No tool part is left half cut: each is whole or gone.
    expect(clipped.parts.some((p) => p.type === "tool-read_url")).toBe(false);
  });
});

describe("summarize", () => {
  it("asks the small model with the rules, and logs what it cost", async () => {
    const model = mockTextModel("  The person asked about laptops.  ");
    const costs: ReplyCost[] = [];
    const summary = await summarize(
      model,
      [say("q1", "user"), pageRead("a1", 50)],
      { onCost: (cost) => costs.push(cost) },
    );
    expect(summary).toBe("The person asked about laptops.");
    expect(promptOf(model)).toContain(SUMMARY_RULES.slice(0, 60));
    expect(promptOf(model)).toContain("Person: q1");
    expect(promptOf(model)).toContain("[read_url");
    expect(model.doGenerateCalls[0].maxOutputTokens).toBe(300);
    expect(costs[0]).toMatchObject({ conversationId: "summary" });
    await summarize(model, [say("q1", "user")], {
      conversationId: "chat-42",
      onCost: (cost) => costs.push(cost),
    });
    expect(costs[1]).toMatchObject({ conversationId: "summary:chat-42" });
  });
});

describe("compact", () => {
  it("calls no model when the history fits", async () => {
    const model = mockTextModel("unused");
    const history = [say("q1", "user"), say("a1", "assistant")];
    expect(await compact(model, history, 10_000, quiet)).toEqual({
      messages: history,
    });
    expect(model.doGenerateCalls).toHaveLength(0);
  });

  it("summarizes only what it dropped, and keeps the rest word for word", async () => {
    const model = mockTextModel("The person said they are on Finance.");
    const history = [
      say("first-question", "user"),
      say("dropped-reply", "assistant", 200),
      say("dropped-question", "user", 200),
      say("kept-reply", "assistant"),
      say("kept-question", "user"),
    ];
    const result = await compact(model, history, 60, quiet);
    expect(ids(result.messages)).toEqual([
      "first-question",
      "kept-reply",
      "kept-question",
    ]);
    expect(result.summary).toBe("The person said they are on Finance.");
    const prompt = promptOf(model);
    expect(prompt).toContain("dropped-reply");
    expect(prompt).toContain("dropped-question");
    expect(prompt).not.toContain("kept-question");
    expect(prompt).not.toContain("first-question");
  });

  it("asks once for the same dropped messages on the next turn", async () => {
    const model = mockTextModel("Summary once.");
    const history = [
      say("cache-q1", "user"),
      say("cache-a1", "assistant", 300),
      say("cache-q2", "user"),
    ];
    await compact(model, history, 40, quiet);
    const again = await compact(model, history, 40, quiet);
    expect(again.summary).toBe("Summary once.");
    expect(model.doGenerateCalls).toHaveLength(1);
  });

  it("keeps one summary per model", async () => {
    const history = [
      say("per-model-q1", "user"),
      say("per-model-a1", "assistant", 300),
      say("per-model-q2", "user"),
    ];
    const first = mockTextModel("From the first model.");
    const second = new MockLanguageModelV4({
      modelId: "another-model",
      doGenerate: mockTextModel("From the second model.").doGenerate,
    });
    await compact(first, history, 40, quiet);
    expect((await compact(second, history, 40, quiet)).summary).toBe(
      "From the second model.",
    );
  });

  it("keeps no summary for a reply that was stopped", async () => {
    const stop = new AbortController();
    const history = [
      say("stopped-q1", "user"),
      say("stopped-a1", "assistant", 300),
      say("stopped-q2", "user"),
    ];
    // A summarizer that finishes even though the reply was stopped.
    const late = new MockLanguageModelV4({
      doGenerate: async () => {
        stop.abort();
        return mockTextModel("Too late.").doGenerate({ prompt: [] });
      },
    });
    const stopped = await compact(late, history, 40, {
      ...quiet,
      signal: stop.signal,
    });
    expect(stopped.summary).toBeUndefined();
    const next = mockTextModel("Asked again.");
    expect((await compact(next, history, 40, quiet)).summary).toBe(
      "Asked again.",
    );
  });

  it("goes on without a summary when the model fails", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const model = new MockLanguageModelV4({
      doGenerate: async () => {
        throw new Error("overloaded");
      },
    });
    const result = await compact(
      model,
      [
        say("fail-q1", "user"),
        say("fail-a1", "assistant", 300),
        say("fail-q2", "user"),
      ],
      40,
      quiet,
    );
    expect(ids(result.messages)).toEqual(["fail-q1", "fail-q2"]);
    expect(result.summary).toBeUndefined();
    expect(error).toHaveBeenCalled();
  });
});

describe("summaryNote", () => {
  it("says the summary is of earlier messages, and is empty without one", () => {
    expect(summaryNote("They asked about laptops.")).toMatch(
      /^Earlier in this conversation.*They asked about laptops\.$/,
    );
    expect(summaryNote(undefined)).toBe("");
  });
});
