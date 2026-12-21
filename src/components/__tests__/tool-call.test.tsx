import type { ToolUIPart } from "ai";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ToolCall } from "@/components/tool-call";

const render = (part: ToolUIPart) =>
  renderToStaticMarkup(<ToolCall part={part} />);

const call = {
  type: "tool-calculator",
  toolCallId: "t1",
  input: { expression: "1+1" },
} as const;

describe("ToolCall", () => {
  it("shows a denied call as not run", () => {
    const markup = render({
      ...call,
      state: "output-denied",
      approval: { id: "a1", approved: false },
    });
    expect(markup).toContain('data-state="output-denied"');
    expect(markup).toContain("Not run");
    expect(markup).not.toContain("✓");
    expect(markup).not.toContain("Output</dt>");
  });

  it("ticks a finished call", () => {
    const markup = render({ ...call, state: "output-available", output: 2 });
    expect(markup).toContain("✓");
  });

  it("crosses a failed call", () => {
    const markup = render({
      ...call,
      state: "output-error",
      errorText: "Bad expression.",
    });
    expect(markup).toContain("✕");
    expect(markup).not.toContain("✓");
  });
});
