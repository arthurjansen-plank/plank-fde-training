import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { HistoryList } from "@/components/history";
import { upsert } from "@/lib/conversations";

describe("HistoryList", () => {
  it("lists each conversation with a link that opens it and a delete button", () => {
    const list = upsert(
      upsert(
        [],
        "c1",
        [
          {
            id: "m1",
            role: "user",
            parts: [{ type: "text", text: "Refunds?" }],
          },
        ],
        Date.UTC(2026, 11, 9, 12),
      ),
      "c2",
      [
        {
          id: "m2",
          role: "user",
          parts: [{ type: "text", text: "1234 * 5678" }],
        },
      ],
      Date.UTC(2026, 11, 10, 12),
    );
    const markup = renderToStaticMarkup(<HistoryList conversations={list} />);
    expect(markup.indexOf("1234 * 5678")).toBeLessThan(
      markup.indexOf("Refunds?"),
    );
    expect(markup).toContain('href="/chat?c=c2"');
    expect(markup).toContain("Dec 10 · 1 message");
    expect(markup).toContain('aria-label="Delete &quot;Refunds?&quot;"');
  });

  it("offers a new chat when there is none", () => {
    const markup = renderToStaticMarkup(<HistoryList conversations={[]} />);
    expect(markup).toContain("No conversations yet.");
    expect(markup).toContain('href="/chat"');
  });
});
