import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Chat } from "@/components/chat";

describe("Chat", () => {
  it("renders an empty conversation with the message box and its keys", () => {
    const markup = renderToStaticMarkup(<Chat id="test" />);
    expect(markup).toContain('placeholder="Ask WorkBot anything…"');
    expect(markup).toContain("Enter to send · Shift+Enter for a new line");
    expect(markup).toContain("Send ↵");
    expect(markup).not.toContain("Stop");
  });
});
