import type Anthropic from "@anthropic-ai/sdk";
import type OpenAI from "openai";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import {
  anthropic,
  type Completion,
  MAX_TOOL_ROUNDS,
  openai,
  runTool,
  type ToolCall,
} from "@/lib/providers";
import { inputJsonSchema, tool } from "@/lib/tool";
import { calculator } from "@/lib/tools";

// The tool loop on both providers, over recorded streams: each SDK parses a
// fake Server-Sent Events answer, and the tests read the exact request
// bodies sent back.

function sse(events: { type: string }[]): Response {
  const body = events
    .map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`)
    .join("");
  return new Response(body, {
    headers: { "content-type": "text/event-stream" },
  });
}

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

const QUESTION = "What is 1234 * 5678?";
const completion: Completion = {
  model: "test-model",
  system: "Use tools.",
  messages: [{ role: "user", content: QUESTION }],
  tools: [calculator],
};

async function run(stream: (c: Completion, e: never) => Promise<unknown>) {
  const pieces: string[] = [];
  const calls: ToolCall[] = [];
  const usage = await (
    stream as (
      c: Completion,
      e: { text(d: string): void; tool(c: ToolCall): void },
    ) => Promise<unknown>
  )(completion, {
    text: (d) => pieces.push(d),
    tool: (c) => calls.push(c),
  });
  return { text: pieces.join(""), calls, usage };
}

// ---------------------------------------------------------------- Anthropic

type Block =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; json: string };

function claudeTurn(
  blocks: Block[],
  stopReason: string,
  usage = { input: 20, output: 5 },
): Anthropic.RawMessageStreamEvent[] {
  const events: unknown[] = [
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
        usage: { input_tokens: usage.input, output_tokens: 1 },
      },
    },
  ];
  blocks.forEach((block, index) => {
    if (block.type === "text") {
      events.push(
        {
          type: "content_block_start",
          index,
          content_block: { type: "text", text: "", citations: null },
        },
        {
          type: "content_block_delta",
          index,
          delta: { type: "text_delta", text: block.text },
        },
      );
    } else {
      events.push(
        {
          type: "content_block_start",
          index,
          content_block: {
            type: "tool_use",
            id: block.id,
            name: block.name,
            input: {},
          },
        },
        {
          type: "content_block_delta",
          index,
          delta: { type: "input_json_delta", partial_json: block.json },
        },
      );
    }
    events.push({ type: "content_block_stop", index });
  });
  events.push(
    {
      type: "message_delta",
      delta: { stop_reason: stopReason, stop_sequence: null },
      usage: { output_tokens: usage.output },
    },
    { type: "message_stop" },
  );
  return events as Anthropic.RawMessageStreamEvent[];
}

const askCalculator: Block[] = [
  { type: "text", text: "Let me compute." },
  {
    type: "tool_use",
    id: "toolu_1",
    name: "calculator",
    json: '{"expression":"1234 * 5678"}',
  },
];

describe("anthropic() with tools", () => {
  it("runs the tool, sends the exact tool_result back, and streams the answer", async () => {
    const { fetch, bodies } = fakeFetch(
      sse(claudeTurn(askCalculator, "tool_use", { input: 100, output: 30 })),
      sse(
        claudeTurn([{ type: "text", text: " It is 7006652." }], "end_turn", {
          input: 150,
          output: 8,
        }),
      ),
    );
    const { text, calls, usage } = await run(
      anthropic({ apiKey: "k", fetch }).stream,
    );

    expect(text).toBe("Let me compute. It is 7006652.");
    expect(calls).toEqual([
      {
        name: "calculator",
        input: { expression: "1234 * 5678" },
        result: "1234 * 5678 = 7006652",
        isError: false,
      },
    ]);
    expect(usage).toEqual({ inputTokens: 250, outputTokens: 38 });

    expect(bodies[0].tools).toEqual([
      {
        name: "calculator",
        description: calculator.description,
        input_schema: inputJsonSchema(calculator),
      },
    ]);
    expect(bodies[1].messages).toEqual([
      { role: "user", content: QUESTION },
      {
        role: "assistant",
        content: [
          { type: "text", text: "Let me compute.", citations: null },
          {
            type: "tool_use",
            id: "toolu_1",
            name: "calculator",
            input: { expression: "1234 * 5678" },
          },
        ],
      },
      {
        role: "user",
        content: [
          {
            type: "tool_result",
            tool_use_id: "toolu_1",
            content: "1234 * 5678 = 7006652",
          },
        ],
      },
    ]);
  });

  it("sends a failure back as is_error, for the model to fix", async () => {
    const { fetch, bodies } = fakeFetch(
      sse(
        claudeTurn(
          [
            {
              type: "tool_use",
              id: "toolu_2",
              name: "calculator",
              json: '{"expression":"1 / 0"}',
            },
          ],
          "tool_use",
        ),
      ),
      sse(
        claudeTurn(
          [{ type: "text", text: "Can't divide by zero." }],
          "end_turn",
        ),
      ),
    );
    const { calls } = await run(anthropic({ apiKey: "k", fetch }).stream);
    expect(calls[0].isError).toBe(true);
    const messages = bodies[1].messages as { content: unknown }[];
    expect(messages.at(-1)?.content).toEqual([
      {
        type: "tool_result",
        tool_use_id: "toolu_2",
        content: expect.stringContaining("not a finite number"),
        is_error: true,
      },
    ]);
  });

  it("runs nothing when the reply is cut off (max_tokens) inside a tool call", async () => {
    const cut: Block[] = [
      { type: "tool_use", id: "toolu_3", name: "calculator", json: '{"expr' },
    ];
    const { fetch } = fakeFetch(sse(claudeTurn(cut, "max_tokens")));
    const { calls } = await run(anthropic({ apiKey: "k", fetch }).stream);
    expect(calls).toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it(`after ${MAX_TOOL_ROUNDS} rounds, makes one last call with tools off, and uses its answer`, async () => {
    const rounds = Array.from({ length: MAX_TOOL_ROUNDS }, () =>
      sse(claudeTurn(askCalculator, "tool_use")),
    );
    const { fetch, bodies } = fakeFetch(
      ...rounds,
      sse(claudeTurn([{ type: "text", text: " Done: 7006652." }], "end_turn")),
    );
    const { text, calls } = await run(anthropic({ apiKey: "k", fetch }).stream);
    expect(calls).toHaveLength(MAX_TOOL_ROUNDS);
    expect(text.endsWith("Done: 7006652.")).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(MAX_TOOL_ROUNDS + 1);
    expect(bodies[MAX_TOOL_ROUNDS - 1]).not.toHaveProperty("tool_choice");
    expect(bodies[MAX_TOOL_ROUNDS].tool_choice).toEqual({ type: "none" });
  });

  it("stops if the model still asks for a tool on the last call", async () => {
    const rounds = Array.from({ length: MAX_TOOL_ROUNDS + 1 }, () =>
      sse(claudeTurn(askCalculator, "tool_use")),
    );
    const { fetch } = fakeFetch(...rounds);
    const calls: ToolCall[] = [];
    await expect(
      anthropic({ apiKey: "k", fetch }).stream(completion, {
        text: () => {},
        tool: (c) => calls.push(c),
      }),
    ).rejects.toThrow(`after ${MAX_TOOL_ROUNDS} rounds`);
    expect(calls).toHaveLength(MAX_TOOL_ROUNDS);
  });
});

// ------------------------------------------------------------------- OpenAI

type OutputItem = Record<string, unknown>;

function openaiTurn(
  output: OutputItem[],
  texts: string[] = [],
  status: "completed" | "incomplete" = "completed",
  usage = { input_tokens: 40, output_tokens: 10 },
): OpenAI.Responses.ResponseStreamEvent[] {
  const response = {
    id: "resp_1",
    object: "response",
    status,
    model: "test-model",
    output,
    usage,
    ...(status === "incomplete" && {
      incomplete_details: { reason: "max_output_tokens" },
    }),
  };
  return [
    {
      type: "response.created",
      sequence_number: 0,
      response: { ...response, status: "in_progress", output: [] },
    },
    ...texts.map((delta, i) => ({
      type: "response.output_text.delta",
      sequence_number: i + 1,
      item_id: "msg_1",
      output_index: 0,
      content_index: 0,
      delta,
      logprobs: [],
    })),
    {
      type: `response.${status}`,
      sequence_number: texts.length + 1,
      response,
    },
  ] as unknown as OpenAI.Responses.ResponseStreamEvent[];
}

const reasoning = {
  id: "rs_1",
  type: "reasoning",
  summary: [],
  encrypted_content: "encrypted-thoughts",
};
const functionCall = {
  id: "fc_1",
  type: "function_call",
  call_id: "call_1",
  name: "calculator",
  arguments: '{"expression":"1234 * 5678"}',
  status: "completed",
};

describe("openai() with tools", () => {
  it("runs the function call and sends back the reasoning, the call and its output", async () => {
    const answer = {
      id: "msg_2",
      type: "message",
      role: "assistant",
      status: "completed",
      content: [{ type: "output_text", text: "7006652", annotations: [] }],
    };
    const { fetch, bodies } = fakeFetch(
      sse(openaiTurn([reasoning, functionCall])),
      sse(
        openaiTurn([answer], ["7006652"], "completed", {
          input_tokens: 60,
          output_tokens: 4,
        }),
      ),
    );
    const { text, calls, usage } = await run(
      openai({ apiKey: "k", fetch }).stream,
    );

    expect(text).toBe("7006652");
    expect(calls).toEqual([
      {
        name: "calculator",
        input: { expression: "1234 * 5678" },
        result: "1234 * 5678 = 7006652",
        isError: false,
      },
    ]);
    expect(usage).toEqual({ inputTokens: 100, outputTokens: 14 });

    expect(bodies[0]).toMatchObject({
      tools: [
        {
          type: "function",
          name: "calculator",
          description: calculator.description,
          parameters: inputJsonSchema(calculator),
          strict: false,
        },
      ],
      include: ["reasoning.encrypted_content"],
      store: false,
    });
    // Sent back without its id: with store false, OpenAI has no item to look up.
    const callWithoutId: Record<string, unknown> = { ...functionCall };
    delete callWithoutId.id;
    expect(bodies[1].input).toEqual([
      { role: "user", content: QUESTION },
      reasoning,
      callWithoutId,
      {
        type: "function_call_output",
        call_id: "call_1",
        output: "1234 * 5678 = 7006652",
      },
    ]);
  });

  it("sends an unknown tool back as an error output", async () => {
    const { fetch, bodies } = fakeFetch(
      sse(openaiTurn([{ ...functionCall, name: "delete_everything" }])),
      sse(openaiTurn([], ["Sorry."])),
    );
    const { calls } = await run(openai({ apiKey: "k", fetch }).stream);
    expect(calls[0]).toMatchObject({
      name: "delete_everything",
      isError: true,
    });
    expect((bodies[1].input as unknown[]).at(-1)).toEqual({
      type: "function_call_output",
      call_id: "call_1",
      output: expect.stringMatching(
        /^Error: There is no tool named "delete_everything"/,
      ),
    });
  });

  it(`after ${MAX_TOOL_ROUNDS} rounds, asks once more with tool_choice none`, async () => {
    const rounds = Array.from({ length: MAX_TOOL_ROUNDS }, () =>
      sse(openaiTurn([functionCall])),
    );
    const { fetch, bodies } = fakeFetch(
      ...rounds,
      sse(openaiTurn([], ["7006652"])),
    );
    const { text, calls } = await run(openai({ apiKey: "k", fetch }).stream);
    expect(calls).toHaveLength(MAX_TOOL_ROUNDS);
    expect(text).toBe("7006652");
    expect(bodies[MAX_TOOL_ROUNDS].tool_choice).toBe("none");
    expect(bodies[0]).not.toHaveProperty("tool_choice");
  });

  it("runs nothing when the reply is cut off inside a function call", async () => {
    const cut = { ...functionCall, arguments: '{"expre', status: "incomplete" };
    const { fetch } = fakeFetch(sse(openaiTurn([cut], [], "incomplete")));
    const calls: ToolCall[] = [];
    await expect(
      openai({ apiKey: "k", fetch }).stream(completion, {
        text: () => {},
        tool: (c) => calls.push(c),
      }),
    ).rejects.toThrow("max_output_tokens");
    expect(calls).toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

// ------------------------------------------------------------------ runTool

describe("runTool", () => {
  const boom = tool({
    name: "boom",
    description: "Fails.",
    access: "public",
    input: z.object({ n: z.number() }),
    run: () => {
      throw new Error("Out of order. Try later.");
    },
  });

  it("turns an unknown tool, invalid input and a throw into error results", async () => {
    expect(await runTool([boom], "nope", {})).toMatchObject({
      isError: true,
      result: expect.stringContaining('no tool named "nope". Available: boom'),
    });
    expect(await runTool([boom], "boom", { n: "x" })).toMatchObject({
      isError: true,
      result: expect.stringMatching(/^Invalid input for boom: n: .*Fix it/),
    });
    expect(await runTool([boom], "boom", { n: 1 })).toEqual({
      name: "boom",
      input: { n: 1 },
      result: "Out of order. Try later.",
      isError: true,
    });
  });
});
