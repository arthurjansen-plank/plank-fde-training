import { readUIMessageStream, type UIMessage, type UIMessageChunk } from "ai";
import { describe, expect, it } from "vitest";

import { readUIStream } from "@/test/mock-model";

import { calculator } from "../tools";
import { chatModel, chatTools, streamChat } from "../web-chat";

// The web chat on the real API: run with npm run test:live, never npm test.
// It signs in like the route: the key, or `ant auth login` without one.

const MODEL = "claude-haiku-5-5";

describe("streamChat() on the real API", () => {
  it(`${MODEL} multiplies through the calculator, and the stream shows the call`, async () => {
    const messages: UIMessage[] = [
      {
        id: "m1",
        role: "user",
        parts: [{ type: "text", text: "What is 1234 * 5678?" }],
      },
    ];
    const parts = await readUIStream(
      await streamChat({
        messages,
        model: chatModel({ provider: "anthropic", model: MODEL }),
        tools: chatTools([calculator]),
      }),
    );

    const call = parts.find((p) => p.type === "tool-input-available");
    expect(call, "the model called a tool").toMatchObject({
      toolName: "calculator",
    });
    console.info("tool call:", JSON.stringify(call?.input));
    const answer = parts
      .filter((p) => p.type === "text-delta")
      .map((p) => p.delta)
      .join("");
    expect(answer.replace(/[,.\s]/g, "")).toContain("7006652");
    expect(parts.at(-1)?.type).toBe("finish");
  });
});

// The assistant message a browser keeps from a reply, built the way useChat
// builds it, reasoning (with its signature) included.
async function replyMessage(response: Response): Promise<UIMessage> {
  const chunks = (await readUIStream(response)) as UIMessageChunk[];
  const stream = new ReadableStream<UIMessageChunk>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    },
  });
  let last: UIMessage | undefined;
  for await (const message of readUIMessageStream({ stream })) last = message;
  if (!last) throw new Error("no reply");
  return last;
}

describe("a second turn after the instructions changed", () => {
  it(`${MODEL} answers, though turn 1's thinking was signed under other notes`, async () => {
    const model = chatModel({ provider: "anthropic", model: MODEL });
    const first: UIMessage = {
      id: "u1",
      role: "user",
      parts: [{ type: "text", text: "Think it over: is 17 a prime number?" }],
    };
    const reply = await replyMessage(
      await streamChat({
        messages: [first],
        model,
        tools: {},
        notes: ["Note A."],
      }),
    );
    console.info("turn 1 parts:", reply.parts.map((p) => p.type).join(","));

    // Between turns WorkBot learned something, so the notes differ.
    const parts = await readUIStream(
      await streamChat({
        messages: [
          first,
          reply,
          {
            id: "u2",
            role: "user",
            parts: [{ type: "text", text: "And 21?" }],
          },
        ],
        model,
        tools: {},
        notes: ["Note B: the person wants short answers."],
      }),
    );
    expect(parts.filter((p) => p.type === "error")).toEqual([]);
    expect(parts.some((p) => p.type === "text-delta")).toBe(true);
  });
});
