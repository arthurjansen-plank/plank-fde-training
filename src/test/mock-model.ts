import type { LanguageModelV4StreamPart } from "@ai-sdk/provider";
import { simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";

// A fake AI SDK model for tests: each call streams the next scripted step,
// with no network. A step is text, or one tool call with its JSON input.

export type MockStep = { text: string } | { tool: string; input: unknown };

const USAGE = {
  inputTokens: {
    total: 10,
    noCache: 10,
    cacheRead: undefined,
    cacheWrite: undefined,
  },
  outputTokens: { total: 5, text: 5, reasoning: undefined },
};

function chunks(step: MockStep, index: number): LanguageModelV4StreamPart[] {
  if ("text" in step) {
    const id = `text-${index}`;
    return [
      { type: "text-start" as const, id },
      ...step.text
        .split(/(?<= )/)
        .map((delta) => ({ type: "text-delta" as const, id, delta })),
      { type: "text-end" as const, id },
      {
        type: "finish" as const,
        finishReason: { unified: "stop" as const, raw: undefined },
        usage: USAGE,
      },
    ];
  }
  return [
    {
      type: "tool-call" as const,
      toolCallId: `call-${index}`,
      toolName: step.tool,
      input: JSON.stringify(step.input),
    },
    {
      type: "finish" as const,
      finishReason: { unified: "tool-calls" as const, raw: undefined },
      usage: USAGE,
    },
  ];
}

export function mockModel(...steps: MockStep[]) {
  let call = 0;
  return new MockLanguageModelV4({
    doStream: async () => {
      const step = steps[Math.min(call, steps.length - 1)];
      const stream = simulateReadableStream({ chunks: chunks(step, call) });
      call += 1;
      return { stream };
    },
  });
}

// Reads a UI message stream response into its parts, in order.
export async function readUIStream(
  response: Response,
): Promise<Record<string, unknown>[]> {
  const text = await response.text();
  return text
    .split("\n")
    .filter((line) => line.startsWith("data: ") && line !== "data: [DONE]")
    .map((line) => JSON.parse(line.slice("data: ".length)));
}

// A fake model for generateText: every call answers `text`. Each call's
// prompt is kept (doGenerateCalls), so a test can read what the model got.
export function mockTextModel(text: string) {
  return new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [{ type: "text" as const, text }],
      finishReason: { unified: "stop" as const, raw: undefined },
      usage: USAGE,
      warnings: [],
    }),
  });
}

// The same, answering `value` as JSON text, the way a model answers
// Output.object.
export function mockObjectModel(value: unknown) {
  return mockTextModel(JSON.stringify(value));
}

// One scripted step of an agent: what the model says, and the tools it calls.
export type AgentStep = {
  say?: string;
  calls?: { tool: string; input: unknown }[];
  // A slow model: wait this long before answering.
  waitMs?: number;
};

// A fake model for an agent loop (generateText, one call per step): each
// call answers with the next step of the script, the last one repeating.
// Each call's prompt is kept (doGenerateCalls) for the test to read. Its id
// is a listed model's (Haiku), so the agent's dollar limit has a price.
export function mockAgentModel(...steps: AgentStep[]) {
  let call = 0;
  return new MockLanguageModelV4({
    modelId: "claude-haiku-5-5",
    doGenerate: async ({ abortSignal }) => {
      const step = steps[Math.min(call, steps.length - 1)];
      const index = call;
      call += 1;
      if (step.waitMs) {
        await new Promise((resolve, reject) => {
          const timer = setTimeout(resolve, step.waitMs);
          abortSignal?.addEventListener("abort", () => {
            clearTimeout(timer);
            reject(abortSignal.reason);
          });
        });
      }
      const calls = step.calls ?? [];
      return {
        content: [
          ...(step.say ? [{ type: "text" as const, text: step.say }] : []),
          ...calls.map((c, i) => ({
            type: "tool-call" as const,
            toolCallId: `call-${index}-${i}`,
            toolName: c.tool,
            input: JSON.stringify(c.input),
          })),
        ],
        finishReason: {
          unified:
            calls.length > 0 ? ("tool-calls" as const) : ("stop" as const),
          raw: undefined,
        },
        usage: USAGE,
        warnings: [],
      };
    },
  });
}
