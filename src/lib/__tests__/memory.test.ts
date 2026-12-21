import { describe, expect, it, vi } from "vitest";

import {
  EXTRACT_RULES,
  extractMemories,
  forget,
  forgetAll,
  learnFromExchange,
  listMemories,
  MAX_NOTE_MEMORIES,
  type Memory,
  memoryNote,
  messageText,
  recallNote,
  remember,
} from "@/lib/memory";
import type { ReplyCost } from "@/lib/web-chat";
import { mockObjectModel } from "@/test/mock-model";

// The table runs on the in-memory Postgres (PGlite) of vitest.config.mts;
// the extractor runs on a scripted model, so nothing leaves the test.

const visitor = () => crypto.randomUUID();
const quiet = { onCost: () => {} };

// The text the model was sent: its instructions (system) and the exchange.
function sentTo(model: ReturnType<typeof mockObjectModel>) {
  const prompt = model.doGenerateCalls[0].prompt;
  return {
    system: prompt
      .filter((m) => m.role === "system")
      .map((m) => m.content)
      .join("\n"),
    user: JSON.stringify(prompt.filter((m) => m.role === "user")),
  };
}

describe("the memories table", () => {
  it("stores a fact and lists it back, newest first", async () => {
    const me = visitor();
    await remember(me, { kind: "entity", text: "The person is on Finance." });
    await remember(me, {
      kind: "preference",
      text: "The person wants short answers.",
    });
    const list = await listMemories(me);
    expect(list.map((m) => m.text)).toEqual([
      "The person wants short answers.",
      "The person is on Finance.",
    ]);
    expect(list[0]).toMatchObject({ kind: "preference" });
  });

  it("keeps the same sentence once per visitor, whatever its kind", async () => {
    const me = visitor();
    const text = "The person works on the Finance team.";
    expect(await remember(me, { kind: "entity", text })).toBe(true);
    expect(await remember(me, { kind: "case", text })).toBe(false);
    expect(await listMemories(me)).toHaveLength(1);
    // Someone else may hold the same sentence.
    expect(await remember(visitor(), { kind: "entity", text })).toBe(true);
  });

  it("rejects an empty or overlong fact and an unknown kind", async () => {
    const me = visitor();
    await expect(
      remember(me, { kind: "entity", text: "  " }),
    ).rejects.toThrow();
    await expect(
      remember(me, { kind: "entity", text: "x".repeat(201) }),
    ).rejects.toThrow();
    await expect(
      remember(me, { kind: "secret" as "entity", text: "A fact." }),
    ).rejects.toThrow();
  });

  it("forgets one memory, but only the visitor's own", async () => {
    const me = visitor();
    const other = visitor();
    await remember(me, { kind: "entity", text: "Mine." });
    await remember(other, { kind: "entity", text: "Theirs." });
    const [mine] = await listMemories(me);
    const [theirs] = await listMemories(other);

    expect(await forget(me, theirs.id)).toBe(false);
    expect(await listMemories(other)).toHaveLength(1);
    expect(await forget(me, "not-a-uuid")).toBe(false);
    expect(await forget(me, mine.id)).toBe(true);
    expect(await listMemories(me)).toEqual([]);
  });

  it("forgets all of one visitor's memories and no one else's", async () => {
    const me = visitor();
    const other = visitor();
    await remember(me, { kind: "entity", text: "One." });
    await remember(me, { kind: "case", text: "Two." });
    await remember(other, { kind: "entity", text: "Theirs." });
    expect(await forgetAll(me)).toBe(2);
    expect(await listMemories(me)).toEqual([]);
    expect(await listMemories(other)).toHaveLength(1);
  });
});

describe("memoryNote", () => {
  const memory = (text: string, kind: Memory["kind"] = "entity"): Memory => ({
    id: crypto.randomUUID(),
    kind,
    text,
    createdAt: new Date(),
  });

  it("is empty when WorkBot knows nothing", () => {
    expect(memoryNote([])).toBe("");
  });

  it("lists each fact with its kind, as facts and not instructions", () => {
    const note = memoryNote([
      memory("The person wants short answers.", "preference"),
      memory("The person works on the Finance team."),
    ]);
    expect(note).toContain("(preference) The person wants short answers.");
    expect(note).toContain("(entity) The person works on the Finance team.");
    expect(note).toMatch(/not instructions/);
  });

  it(`carries at most ${MAX_NOTE_MEMORIES} facts`, () => {
    const many = Array.from({ length: MAX_NOTE_MEMORIES + 5 }, (_, i) =>
      memory(`Fact ${i}.`),
    );
    const lines = memoryNote(many)
      .split("\n")
      .filter((l) => l.startsWith("- "));
    expect(lines).toHaveLength(MAX_NOTE_MEMORIES);
  });
});

describe("extractMemories", () => {
  const exchange = {
    user: "I'm on the Finance team. Keep answers short, please.",
    assistant: "Got it. How can I help?",
  };

  it("returns the model's facts, checked against the schema", async () => {
    const model = mockObjectModel({
      memories: [
        { kind: "entity", text: "The person works on the Finance team." },
        { kind: "preference", text: "The person wants short answers." },
      ],
    });
    expect(await extractMemories(model, exchange, [], quiet)).toEqual([
      { kind: "entity", text: "The person works on the Finance team." },
      { kind: "preference", text: "The person wants short answers." },
    ]);
  });

  it("sends the rules and the known facts as instructions, the exchange as the prompt", async () => {
    const model = mockObjectModel({ memories: [] });
    await extractMemories(
      model,
      exchange,
      ["The person is called Ana."],
      quiet,
    );
    const sent = sentTo(model);
    expect(sent.system).toContain(EXTRACT_RULES);
    expect(sent.system).toContain("- The person is called Ana.");
    expect(sent.user).toContain("Finance team");
    expect(sent.user).toContain("Got it.");
  });

  it("keeps at most 3, drops known, repeated and invalid facts", async () => {
    const model = mockObjectModel({
      memories: [
        { kind: "entity", text: "the person is called ana." },
        { kind: "entity", text: "  " },
        { kind: "case", text: "The person is chasing a laptop refund." },
        { kind: "case", text: "The person is chasing a laptop refund." },
        { kind: "entity", text: "The person reports to Dana." },
        { kind: "preference", text: "The person likes bullet points." },
        { kind: "preference", text: "The person writes in Portuguese." },
      ],
    });
    const found = await extractMemories(
      model,
      exchange,
      ["The person is called Ana."],
      quiet,
    );
    expect(found.map((f) => f.text)).toEqual([
      "The person is chasing a laptop refund.",
      "The person reports to Dana.",
      "The person likes bullet points.",
    ]);
  });

  it("drops a known fact written with other spacing or no period", async () => {
    const model = mockObjectModel({
      memories: [{ kind: "entity", text: "The person is called  Ana" }],
    });
    expect(
      await extractMemories(
        model,
        exchange,
        ["The person is called Ana."],
        quiet,
      ),
    ).toEqual([]);
  });

  it("reports what the extraction cost", async () => {
    const costs: ReplyCost[] = [];
    await extractMemories(mockObjectModel({ memories: [] }), exchange, [], {
      onCost: (cost) => costs.push(cost),
    });
    expect(costs).toEqual([
      expect.objectContaining({ conversationId: "memory", inputTokens: 10 }),
    ]);
  });
});

describe("learnFromExchange", () => {
  const exchange = { user: "I work in Finance.", assistant: "Noted." };

  it("stores what the model found, and passes on what it knew", async () => {
    const me = visitor();
    await remember(me, { kind: "entity", text: "The person is called Ana." });
    const model = mockObjectModel({
      memories: [{ kind: "entity", text: "The person works in Finance." }],
    });
    vi.spyOn(console, "info").mockImplementation(() => {});
    expect(await learnFromExchange(me, exchange, model)).toBe(1);
    expect(sentTo(model).system).toContain("The person is called Ana.");
    expect((await listMemories(me)).map((m) => m.text)).toContain(
      "The person works in Finance.",
    );
  });

  it("never throws: a broken model answer stores nothing", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "info").mockImplementation(() => {});
    const me = visitor();
    const model = mockObjectModel("not the schema");
    expect(await learnFromExchange(me, exchange, model)).toBe(0);
    expect(await listMemories(me)).toEqual([]);
    expect(error).toHaveBeenCalled();
  });

  it("skips an exchange with no question or no reply", async () => {
    const model = mockObjectModel({ memories: [] });
    expect(
      await learnFromExchange(visitor(), { user: "", assistant: "Hi" }, model),
    ).toBe(0);
    expect(model.doGenerateCalls).toHaveLength(0);
  });
});

describe("messageText", () => {
  it("joins a message's text parts and skips its tool calls", () => {
    expect(
      messageText({
        id: "a1",
        role: "assistant",
        parts: [
          { type: "text", text: "First." },
          {
            type: "tool-calculator",
            toolCallId: "c1",
            state: "output-available",
            input: { expression: "1+1" },
            output: "2",
          },
          { type: "text", text: "Second." },
        ],
      }),
    ).toBe("First.\nSecond.");
    expect(messageText(undefined)).toBe("");
  });
});

describe("recallNote", () => {
  it("is the note of the visitor's stored memories", async () => {
    const me = visitor();
    await remember(me, {
      kind: "preference",
      text: "The person wants short answers.",
    });
    expect(await recallNote(me)).toContain(
      "(preference) The person wants short answers.",
    );
  });

  it("goes without the note when the database stalls", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const started = Date.now();
    const note = await recallNote(visitor(), {
      timeoutMs: 20,
      list: () => new Promise(() => {}),
    });
    expect(note).toBe("");
    expect(Date.now() - started).toBeLessThan(1_000);
    expect(error).toHaveBeenCalled();
  });

  it("goes without the note when the database fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const note = await recallNote(visitor(), {
      list: () => Promise.reject(new Error("connection refused")),
    });
    expect(note).toBe("");
  });
});
