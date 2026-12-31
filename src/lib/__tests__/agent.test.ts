import { describe, expect, it } from "vitest";
import { z } from "zod";

import { type AgentToolCall, DEFAULT_LIMITS, runAgent } from "@/lib/agent";
import { tool } from "@/lib/tool";
import { mockAgentModel } from "@/test/mock-model";

// The loop against a scripted model: each step of the script is one model
// call, so the tests decide exactly what the "model" does next.

const lookup = tool({
  name: "lookup",
  description: "Looks up a word.",
  access: "public",
  input: z.object({ word: z.string() }),
  run: ({ word }) => `${word} means something.`,
});

const broken = tool({
  name: "broken",
  description: "Always fails.",
  access: "public",
  input: z.object({}),
  run: () => {
    throw new Error("The archive is offline.");
  },
});

const finish = tool({
  name: "finish",
  description: "Ends the task with the answer.",
  access: "public",
  input: z.object({ answer: z.string() }),
  run: ({ answer }) => `Answer: ${answer}`,
});

const tools = [lookup, broken, finish];

// The tool results the model received on a given call, as text.
function toolResultsSeen(
  model: ReturnType<typeof mockAgentModel>,
  call: number,
): string {
  const prompt = model.doGenerateCalls[call].prompt;
  return JSON.stringify(prompt.filter((m) => m.role === "tool"));
}

describe("runAgent", () => {
  it("goes through a tool, hands back its result, then ends with the done tool", async () => {
    const model = mockAgentModel(
      {
        say: "I'll look the word up.",
        calls: [{ tool: "lookup", input: { word: "agent" } }],
      },
      {
        say: "Now I can answer.",
        calls: [{ tool: "finish", input: { answer: "done" } }],
      },
    );
    const thoughts: string[] = [];
    const seen: AgentToolCall[] = [];
    const run = await runAgent({
      model,
      system: "You are a test agent.",
      task: "What does agent mean?",
      tools,
      done: "finish",
      on: { thought: (t) => thoughts.push(t), tool: (c) => seen.push(c) },
    });

    expect(run).toMatchObject({
      stopped: "answered",
      answer: "Answer: done",
      steps: 2,
    });
    expect(thoughts).toEqual(["I'll look the word up.", "Now I can answer."]);
    expect(seen.map((c) => [c.name, c.failed])).toEqual([
      ["lookup", false],
      ["finish", false],
    ]);
    // The second call carries the result of the first one's tool call.
    expect(toolResultsSeen(model, 1)).toContain("agent means something.");
    expect(toolResultsSeen(model, 1)).toContain("call-0-0");
    expect(model.doGenerateCalls[0].prompt[0]).toMatchObject({
      role: "system",
      content: "You are a test agent.",
    });
    // 2 calls of 10 input and 5 output tokens, at Haiku's price.
    expect(run.usage).toEqual({
      inputTokens: 20,
      outputTokens: 10,
      dollars: (20 * 0.1 + 10 * 0.5) / 1_000_000,
    });
  });

  it("sends a failing tool back as an error, and keeps going", async () => {
    const model = mockAgentModel(
      {
        say: "Let me check the archive.",
        calls: [{ tool: "broken", input: {} }],
      },
      { calls: [{ tool: "lookup", input: { word: "archive" } }] },
      { calls: [{ tool: "finish", input: { answer: "found it elsewhere" } }] },
    );
    const run = await runAgent({
      model,
      system: "s",
      task: "t",
      tools,
      done: "finish",
    });
    expect(run.stopped).toBe("answered");
    expect(run.calls[0]).toMatchObject({
      name: "broken",
      failed: true,
      result: "The archive is offline.",
    });
    const seen = toolResultsSeen(model, 1);
    expect(seen).toContain("error-text");
    expect(seen).toContain("The archive is offline.");
    expect(run.steps).toBe(3);
  });

  it("answers a bad input or an unknown tool with an error the model can fix", async () => {
    const model = mockAgentModel(
      {
        calls: [
          { tool: "lookup", input: { term: "x" } },
          { tool: "teleport", input: {} },
        ],
      },
      { calls: [{ tool: "finish", input: { answer: "ok" } }] },
    );
    const run = await runAgent({
      model,
      system: "s",
      task: "t",
      tools,
      done: "finish",
    });
    expect(run.calls.slice(0, 2).every((c) => c.failed)).toBe(true);
    expect(run.calls[0].result).toMatch(/Invalid input for lookup: word/);
    expect(run.calls[1].result).toMatch(
      /no tool called "teleport".*lookup, broken, finish/,
    );
    // Both results go back in one tool message.
    const toolMessages = model.doGenerateCalls[1].prompt.filter(
      (m) => m.role === "tool",
    );
    expect(toolMessages).toHaveLength(1);
    expect(JSON.stringify(toolMessages[0])).toContain("call-0-1");
    // One result per call: the AI SDK writes its own error for an input that
    // doesn't fit the schema, and a second result for the same call is a 400
    // on Anthropic ("each tool_use must have a single result").
    const ids = toolMessages.flatMap((m) =>
      m.role === "tool"
        ? m.content.flatMap((p) =>
            p.type === "tool-result" ? [p.toolCallId] : [],
          )
        : [],
    );
    expect(ids).toEqual(["call-0-0", "call-0-1"]);
  });

  it("runs nothing after the done tool in the same response", async () => {
    let ran = 0;
    const counted = tool({
      name: "counted",
      description: "Counts its runs.",
      access: "public",
      input: z.object({}),
      run: () => `run ${++ran}`,
    });
    const model = mockAgentModel({
      calls: [
        { tool: "finish", input: { answer: "early" } },
        { tool: "counted", input: {} },
      ],
    });
    const run = await runAgent({
      model,
      system: "s",
      task: "t",
      tools: [...tools, counted],
      done: "finish",
    });
    expect(run).toMatchObject({ stopped: "answered", answer: "Answer: early" });
    expect(ran).toBe(0);
    expect(run.calls.map((c) => c.name)).toEqual(["finish"]);
    // The skipped call still has a result in the history.
    const last = run.messages.at(-1);
    expect(JSON.stringify(last)).toContain("Not run: the task had ended.");
  });

  it("ends when the model answers in text, with no tool call", async () => {
    const model = mockAgentModel({ say: "It means a person who acts." });
    const run = await runAgent({
      model,
      system: "s",
      task: "t",
      tools,
      done: "finish",
    });
    expect(run).toMatchObject({
      stopped: "answered",
      answer: "It means a person who acts.",
      steps: 1,
    });
  });

  it("stops at the step limit with what it has", async () => {
    const model = mockAgentModel({
      calls: [{ tool: "lookup", input: { word: "again" } }],
    });
    const run = await runAgent({
      model,
      system: "s",
      task: "t",
      tools,
      done: "finish",
      limits: { steps: 3 },
    });
    expect(run).toMatchObject({ stopped: "steps", answer: "", steps: 3 });
    expect(run.calls).toHaveLength(3);
    expect(model.doGenerateCalls).toHaveLength(3);
  });

  it("refuses a done tool that is not in the tools", async () => {
    await expect(
      runAgent({
        model: mockAgentModel({}),
        system: "s",
        task: "t",
        tools: [lookup],
        done: "finish",
      }),
    ).rejects.toThrow(/done tool "finish"/);
  });
});

describe("runAgent limits", () => {
  // One call costs 10 input and 5 output tokens at Haiku's price.
  const ONE_CALL = (10 * 0.1 + 5 * 0.5) / 1_000_000;
  const again = { calls: [{ tool: "lookup", input: { word: "again" } }] };

  it("stops at the dollar limit with what it has", async () => {
    const model = mockAgentModel(again);
    const run = await runAgent({
      model,
      system: "s",
      task: "t",
      tools,
      done: "finish",
      limits: { dollars: ONE_CALL * 2.5 },
    });
    expect(run).toMatchObject({ stopped: "dollars", answer: "", steps: 3 });
    expect(run.usage.dollars).toBeGreaterThanOrEqual(ONE_CALL * 2.5);
    // The calls of the first 2 steps are kept; the third step's call came
    // back over budget, so it never ran.
    expect(run.calls).toHaveLength(2);
    expect(JSON.stringify(run.messages.at(-1))).toContain(
      "Not run: the run reached its dollar limit.",
    );
  });

  it("still runs the done tool from the call that went over budget", async () => {
    let ran = 0;
    const counted = tool({
      name: "counted",
      description: "Counts its runs.",
      access: "public",
      input: z.object({}),
      run: () => `run ${++ran}`,
    });
    const model = mockAgentModel({
      calls: [
        { tool: "counted", input: {} },
        { tool: "finish", input: { answer: "the report" } },
      ],
    });
    const run = await runAgent({
      model,
      system: "s",
      task: "t",
      tools: [...tools, counted],
      done: "finish",
      limits: { dollars: ONE_CALL / 2 },
    });
    expect(run).toMatchObject({
      stopped: "answered",
      answer: "Answer: the report",
    });
    expect(ran).toBe(0);
  });

  it("cuts a slow model call short at the time limit", async () => {
    const model = mockAgentModel(again, { ...again, waitMs: 5_000 });
    const started = Date.now();
    const run = await runAgent({
      model,
      system: "s",
      task: "t",
      tools,
      done: "finish",
      limits: { seconds: 0.2 },
    });
    expect(run).toMatchObject({ stopped: "time", steps: 2 });
    expect(run.calls).toHaveLength(1);
    expect(Date.now() - started).toBeLessThan(2_000);
  });

  it("cuts a slow tool short at the time limit", async () => {
    const slow = tool({
      name: "slow",
      description: "Takes its time.",
      access: "public",
      input: z.object({}),
      run: () => new Promise<string>((r) => setTimeout(() => r("late"), 5_000)),
    });
    const model = mockAgentModel(again, {
      calls: [{ tool: "slow", input: {} }],
    });
    const started = Date.now();
    const run = await runAgent({
      model,
      system: "s",
      task: "t",
      tools: [...tools, slow],
      done: "finish",
      limits: { seconds: 0.2 },
    });
    expect(run).toMatchObject({ stopped: "time", steps: 2 });
    expect(run.calls.map((c) => c.name)).toEqual(["lookup"]);
    expect(Date.now() - started).toBeLessThan(2_000);
  });

  it("hands the deadline to the tool, so it can stop its own work", async () => {
    let signal: AbortSignal | undefined;
    const cancellable = tool({
      name: "cancellable",
      description: "Waits until aborted.",
      access: "public",
      input: z.object({}),
      run: (_input, options) => {
        signal = options?.signal;
        return new Promise<string>((_, reject) =>
          options?.signal?.addEventListener("abort", () =>
            reject(new Error("aborted")),
          ),
        );
      },
    });
    const model = mockAgentModel({
      calls: [{ tool: "cancellable", input: {} }],
    });
    const run = await runAgent({
      model,
      system: "s",
      task: "t",
      tools: [...tools, cancellable],
      done: "finish",
      limits: { seconds: 0.1 },
    });
    expect(run.stopped).toBe("time");
    expect(signal?.aborted).toBe(true);
  });

  it("refuses a model with no price, since the dollar limit could not hold", async () => {
    const model = mockAgentModel({});
    Object.defineProperty(model, "modelId", { value: "unpriced-model" });
    await expect(
      runAgent({ model, system: "s", task: "t", tools, done: "finish" }),
    ).rejects.toThrow(/No price for the model "unpriced-model"/);
  });

  it("has defaults of 15 steps, $0.25 and 180 seconds", () => {
    expect(DEFAULT_LIMITS).toEqual({ steps: 15, dollars: 0.25, seconds: 180 });
  });
});
