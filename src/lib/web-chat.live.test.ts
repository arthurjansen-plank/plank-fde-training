import type { UIMessage } from "ai";
import { describe, expect, it } from "vitest";

import { readUIStream } from "@/test/mock-model";

import { calculator } from "./tools";
import { chatModel, chatTools, streamChat } from "./web-chat";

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
    console.log("tool call:", JSON.stringify(call?.input));
    const answer = parts
      .filter((p) => p.type === "text-delta")
      .map((p) => p.delta)
      .join("");
    expect(answer.replace(/[,.\s]/g, "")).toContain("7006652");
    expect(parts.at(-1)?.type).toBe("finish");
  });
});
