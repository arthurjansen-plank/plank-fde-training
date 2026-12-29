import { useChat } from "@ai-sdk/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { Chat, replyError } from "@/components/chat";
import { MODEL_UNREACHABLE } from "@/lib/chat-ui";

// A failed reply only comes from a real request, so the error-state test sets
// what useChat returns; the other tests use the real hook.
vi.mock("@ai-sdk/react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ai-sdk/react")>();
  return { ...actual, useChat: vi.fn(actual.useChat) };
});

describe("Chat", () => {
  it("renders an empty conversation with the message box and its keys", () => {
    const markup = renderToStaticMarkup(<Chat id="test" assistant="WorkBot" />);
    expect(markup).toContain('placeholder="Ask WorkBot anything…"');
    expect(markup).toContain("Enter to send · Shift+Enter for a new line");
    expect(markup).toContain("Send ↵");
    expect(markup).not.toContain("Stop");
  });

  it("names the assistant the page passes", () => {
    const markup = renderToStaticMarkup(<Chat id="test" assistant="Molly" />);
    expect(markup).toContain('placeholder="Ask Molly anything…"');
    expect(markup).toContain("Molly shows each");
    expect(markup).not.toContain("WorkBot");
  });

  it("shows a failed reply in plain words, with a way to try again", () => {
    vi.mocked(useChat).mockReturnValueOnce({
      messages: [],
      sendMessage: vi.fn(),
      status: "error",
      stop: vi.fn(),
      error: new Error('{"error":"Too many requests","retryAfter":42}'),
      regenerate: vi.fn(),
    } as unknown as ReturnType<typeof useChat>);
    const markup = renderToStaticMarkup(<Chat id="test" assistant="WorkBot" />);
    expect(markup).toContain(
      "Too many messages for now. Try again in 42 seconds.",
    );
    expect(markup).toMatch(/>\s*Retry\s*<\/button>/);
  });
});

describe("replyError", () => {
  it("shows the outage message as the stream sent it", () => {
    expect(replyError(new Error(MODEL_UNREACHABLE))).toBe(MODEL_UNREACHABLE);
  });

  it("says plainly when the chat is rate limited", () => {
    expect(
      replyError(new Error('{"error":"Too many requests","retryAfter":42}')),
    ).toBe("Too many messages for now. Try again in 42 seconds.");
  });

  it("says why a question was refused as too long, and nothing internal", () => {
    const refused = (message: string) =>
      new Error(
        JSON.stringify({
          error: "Invalid request",
          issues: [{ code: "custom", path: ["messages"], message }],
        }),
      );
    expect(
      replyError(refused("The question is longer than 4000 characters.")),
    ).toBe("The reply failed: The question is longer than 4000 characters.");
    expect(replyError(refused("Type validation failed: parts[0]"))).toBe(
      "The reply failed: Invalid request.",
    );
  });

  it("shows only the error of any other JSON body", () => {
    expect(replyError(new Error('{"error":"Request too large"}'))).toBe(
      "The reply failed: Request too large.",
    );
  });

  it("keeps plain text as it is", () => {
    expect(replyError(new Error("Failed to fetch"))).toBe(
      "The reply failed: Failed to fetch",
    );
    expect(replyError(new Error("null"))).toBe("The reply failed: null");
  });

  it("says only that the reply failed with no error", () => {
    expect(replyError(undefined)).toBe("The reply failed.");
    expect(replyError(new Error(""))).toBe("The reply failed.");
  });
});
