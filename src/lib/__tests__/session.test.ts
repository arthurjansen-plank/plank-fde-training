import { describe, expect, it } from "vitest";

import { query } from "@/lib/db";
import { Session } from "@/lib/session";
import { SYSTEM_PROMPT } from "@/lib/system-prompt";
import { fakeProvider } from "@/test/fake-provider";

const CLAUDE = [
  { id: "claude-a", inputPerMillion: 1, outputPerMillion: 5 },
  { id: "claude-b", inputPerMillion: 4, outputPerMillion: 20 },
];
const GPT = [{ id: "gpt-a", inputPerMillion: 2, outputPerMillion: 10 }];

function setup() {
  const claude = fakeProvider("anthropic", CLAUDE);
  const gpt = fakeProvider("openai", GPT);
  const session = new Session({
    providers: { anthropic: claude.provider, openai: gpt.provider },
  });
  return { session, claude, gpt };
}

describe("Session", () => {
  it("starts on Anthropic's first model with WorkBot's system prompt", () => {
    const { session } = setup();
    expect(session.provider).toBe("anthropic");
    expect(session.model).toBe("claude-a");
    expect(session.system).toBe(SYSTEM_PROMPT);
  });

  it("streams the reply and sends the whole history with every turn", async () => {
    const { session, claude } = setup();
    claude.replies.push(
      { text: ["Hel", "lo"], usage: { inputTokens: 10, outputTokens: 2 } },
      { text: ["Fine"], usage: { inputTokens: 20, outputTokens: 1 } },
    );
    const pieces: string[] = [];

    expect(await session.send("Hi", { text: (t) => pieces.push(t) })).toBe(
      "Hello",
    );
    await session.send("How are you?", { text: () => {} });

    expect(pieces).toEqual(["Hel", "lo"]);
    expect(session.history).toEqual([
      { role: "user", content: "Hi" },
      { role: "assistant", content: "Hello" },
      { role: "user", content: "How are you?" },
      { role: "assistant", content: "Fine" },
    ]);
    expect(claude.received[1].messages).toEqual(session.history.slice(0, 3));
    expect(claude.received[1].system).toBe(SYSTEM_PROMPT);
  });

  it("offers the registry's tools and passes tool calls on", async () => {
    const { session, claude } = setup();
    const call = { name: "calculator", input: {}, result: "2", isError: false };
    claude.provider.stream = async (completion, events) => {
      claude.received.push(completion);
      events.tool?.(call);
      events.text("2");
      return { inputTokens: 1, outputTokens: 1 };
    };
    const seen: unknown[] = [];
    await session.send("1+1?", { text: () => {}, tool: (c) => seen.push(c) });
    expect(claude.received[0].tools?.map((t) => t.name)).toEqual(
      session.tools.map((t) => t.name),
    );
    expect(session.tools.map((t) => t.name)).toContain("calculator");
    expect(seen).toEqual([call]);
    // Only the question and the final text stay in the history.
    expect(session.history.map((m) => m.content)).toEqual(["1+1?", "2"]);
  });

  it("passes the settings to the provider", async () => {
    const { session, claude } = setup();
    session.effort = "low";
    session.maxTokens = 500;
    session.system = "Be brief.";
    await session.send("Hi", { text: () => {} });
    expect(claude.received[0]).toMatchObject({
      model: "claude-a",
      system: "Be brief.",
      effort: "low",
      maxTokens: 500,
    });
  });

  it("keeps nothing from a failed turn, and the next one starts clean", async () => {
    const { session, claude } = setup();
    claude.replies.push(
      { text: ["One"], usage: { inputTokens: 5, outputTokens: 1 } },
      { error: "429 rate limited" },
    );
    await session.send("First", { text: () => {} });

    await expect(session.send("Second", { text: () => {} })).rejects.toThrow(
      "429 rate limited",
    );
    expect(session.history).toHaveLength(2);
    expect(session.turns).toHaveLength(1);

    await session.send("Third", { text: () => {} });
    expect(claude.received[2].messages.map((m) => m.content)).toEqual([
      "First",
      "One",
      "Third",
    ]);
  });

  it("switches provider mid-conversation and carries the history over", async () => {
    const { session, claude, gpt } = setup();
    await session.send("Hi", { text: () => {} });

    session.setModel("openai");
    expect(session.model).toBe("gpt-a");
    await session.send("Still there?", { text: () => {} });

    expect(claude.received).toHaveLength(1);
    expect(gpt.received[0].model).toBe("gpt-a");
    expect(gpt.received[0].messages.map((m) => m.content)).toEqual([
      "Hi",
      "ok",
      "Still there?",
    ]);
  });

  it("prices each turn by the model that answered it", async () => {
    const { session, claude, gpt } = setup();
    claude.replies.push({
      text: ["a"],
      usage: { inputTokens: 1_000_000, outputTokens: 100_000 },
    });
    gpt.replies.push({
      text: ["b"],
      usage: { inputTokens: 500_000, outputTokens: 200_000 },
    });
    await session.send("1", { text: () => {} });
    session.setModel("openai");
    await session.send("2", { text: () => {} });

    const cost = session.cost();
    // claude-a: 1 + 0.5 = $1.50; gpt-a: 1 + 2 = $3.00.
    expect(cost.models.map((m) => [m.model, m.dollars])).toEqual([
      ["claude-a", 1.5],
      ["gpt-a", 3],
    ]);
    expect(cost.dollars).toBeCloseTo(4.5);
    expect(cost.inputTokens).toBe(1_500_000);
    expect(cost.outputTokens).toBe(300_000);
    expect(cost.unpriced).toEqual([]);
  });

  it("names a model with no price and leaves it out of the total", async () => {
    const { session } = setup();
    await session.send("1", { text: () => {} });
    session.setModel("anthropic", "claude-new");
    await session.send("2", { text: () => {} });

    const cost = session.cost();
    expect(cost.unpriced).toEqual(["claude-new"]);
    expect(cost.dollars).toBeCloseTo((1 * 1 + 1 * 5) / 1_000_000);
    expect(cost.inputTokens).toBe(2);
  });
});

describe("Session and the traces", () => {
  it("records each turn under the terminal, a failed one as failed", async () => {
    await query("DELETE FROM traces");
    const { session, claude } = setup();
    session.setModel("anthropic", "claude-haiku-5-5");
    claude.replies.push({
      text: ["Hi"],
      usage: { inputTokens: 1_000_000, outputTokens: 0 },
    });
    await session.send("Hello", { text: () => {} });
    claude.provider.stream = async () => {
      throw new TypeError("no network");
    };
    await expect(session.send("Again", { text: () => {} })).rejects.toThrow();
    await session.record(
      "claude-haiku-5-5",
      { inputTokens: 5, outputTokens: 5 },
      "research",
    );

    expect(await query("SELECT * FROM traces ORDER BY seq")).toMatchObject([
      { tenant: "terminal", name: "chat", input: 1_000_000, dollars: 0.1 },
      { tenant: "terminal", name: "chat", ok: false, error: "TypeError" },
      { tenant: "terminal", name: "research", ms: null },
    ]);
    // The failed turn isn't counted by /cost.
    expect(session.turns).toHaveLength(2);
  });
});
