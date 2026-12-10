import type { UIMessage } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it, vi } from "vitest";

import {
  CHARS_PER_TOKEN,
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

  it("keeps the newest message even when it alone is over budget", () => {
    const fitted = fitContext(
      [say("q1", "user"), say("a1", "assistant"), say("q2", "user", 900)],
      100,
    );
    expect(ids(fitted.kept)).toEqual(["q1", "q2"]);
    expect(ids(fitted.dropped)).toEqual(["a1"]);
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
