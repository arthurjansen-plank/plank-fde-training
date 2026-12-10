import { readUIMessageStream, type UIMessage, type UIMessageChunk } from "ai";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Message } from "@/components/message";
import { calculator } from "@/lib/tools";
import { chatTools, streamChat } from "@/lib/web-chat";
import { mockModel, readUIStream } from "@/test/mock-model";

const render = (message: UIMessage) =>
  renderToStaticMarkup(<Message message={message} />);

// The reply as the browser builds it from the stream: one snapshot per part.
async function snapshots(): Promise<UIMessage[]> {
  const parts = await readUIStream(
    await streamChat({
      messages: [
        {
          id: "m1",
          role: "user",
          parts: [{ type: "text", text: "What is 1234 * 5678?" }],
        },
      ],
      model: mockModel(
        { tool: "calculator", input: { expression: "1234 * 5678" } },
        { text: "It is **7,006,652**:\n\n```python\nprint(1234 * 5678)\n```" },
      ),
      tools: chatTools([calculator]),
    }),
  );
  const stream = new ReadableStream<UIMessageChunk>({
    start(controller) {
      for (const part of parts) controller.enqueue(part as UIMessageChunk);
      controller.close();
    },
  });
  const seen: UIMessage[] = [];
  for await (const message of readUIMessageStream({ stream })) {
    seen.push(structuredClone(message));
  }
  return seen;
}

describe("Message", () => {
  it("shows a person's message as a bubble with their text", () => {
    const markup = render({
      id: "u1",
      role: "user",
      parts: [{ type: "text", text: "Hi <b>there</b>" }],
    });
    expect(markup).toContain("rounded-2xl");
    expect(markup).toContain("Hi &lt;b&gt;there&lt;/b&gt;");
  });

  it("shows the calculator running, then its result, then the Markdown answer", async () => {
    const seen = (await snapshots()).map(render);

    const running = seen.findIndex((m) => m.includes("Calculating…"));
    const done = seen.findIndex((m) => m.includes("1234 * 5678 = 7006652"));
    const answer = seen.findIndex((m) =>
      m.includes('<strong class="font-semibold">7,006,652</strong>'),
    );
    expect(running).toBeGreaterThanOrEqual(0);
    expect(done).toBeGreaterThan(running);
    expect(answer).toBeGreaterThanOrEqual(done);

    const final = seen.at(-1) ?? "";
    expect(final).toContain('data-state="output-available"');
    expect(final).toContain(">Done<");
    // The code block: highlighted, with its language and a copy button.
    expect(final).toContain("python");
    expect(final).toContain('class="hljs-built_in"');
    expect(final).toContain('aria-label="Copy code"');
    // The tool call comes before the answer.
    expect(final.indexOf("calculator")).toBeLessThan(
      final.indexOf("7,006,652"),
    );
  });

  it("shows a failed tool with its error", () => {
    const markup = render({
      id: "a1",
      role: "assistant",
      parts: [
        {
          type: "tool-read_url",
          toolCallId: "c1",
          state: "output-error",
          input: { url: "http://localhost" },
          errorText: "Refused: localhost is not a public address.",
        },
      ],
    });
    expect(markup).toContain(">Failed<");
    expect(markup).toContain("Refused: localhost is not a public address.");
    expect(markup).toContain("http://localhost");
  });
});
