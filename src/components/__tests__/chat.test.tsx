import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Chat, replyError } from "@/components/chat";

describe("Chat", () => {
  it("renders an empty conversation with the message box and its keys", () => {
    const markup = renderToStaticMarkup(<Chat id="test" />);
    expect(markup).toContain('placeholder="Ask WorkBot anything…"');
    expect(markup).toContain("Enter to send · Shift+Enter for a new line");
    expect(markup).toContain("Send ↵");
    expect(markup).not.toContain("Stop");
  });
});

describe("replyError", () => {
  it("says plainly when the chat is rate limited", () => {
    expect(
      replyError(new Error('{"error":"Too many requests","retryAfter":42}')),
    ).toBe("Too many messages for now. Try again in 42 seconds.");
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
