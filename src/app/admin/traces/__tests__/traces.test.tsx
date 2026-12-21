import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { TraceSummary } from "@/lib/tracing";

import { Traces } from "../traces";

const SUMMARY: TraceSummary = {
  totals: {
    calls: 1200,
    errors: 1,
    dollars: 0.2,
    cached: 41200,
    p50: 1200,
    p95: 4800,
  },
  tenants: [{ tenant: "Visitor 7f3a", calls: 1200, dollars: 0.2 }],
  prompts: [{ prompt: "workbot/system@2", calls: 3, dollars: 0.1, p50: 900 }],
  latest: [
    {
      seq: 1,
      at: new Date("2026-12-17T14:02:11Z"),
      tenant: "Visitor 7f3a",
      name: "chat",
      model: "claude-haiku-5-5",
      input: 2140,
      output: 212,
      cached: 1480,
      dollars: null,
      ms: null,
      ok: false,
      error: "AI_APICallError 529",
    },
  ],
};

describe("Traces", () => {
  it("shows the totals, the spend and the latest calls", () => {
    const markup = renderToStaticMarkup(<Traces summary={SUMMARY} />);
    for (const text of [
      "Visitor 7f3a",
      "1,200",
      "$0.2000",
      "41,200",
      "1.2 s",
      "4.8 s",
      "workbot/system@2",
      "14:02:11",
      "haiku-5-5",
      "AI_APICallError 529",
    ]) {
      expect(markup).toContain(text);
    }
  });

  it("names each table by its heading", () => {
    const markup = renderToStaticMarkup(<Traces summary={SUMMARY} />);
    const ids = ["Spend by tenant", "By prompt version", "Latest calls"].map(
      (title) => {
        const id = markup.match(
          new RegExp(`<h2[^>]*\\sid="([^"]+)"[^>]*>${title}</h2>`),
        )?.[1];
        expect(id, title).toBeDefined();
        expect(markup).toMatch(
          new RegExp(
            `>${title}</h2>.*?<table[^>]*\\saria-labelledby="${id}"`,
            "s",
          ),
        );
        return id;
      },
    );
    expect(new Set(ids).size).toBe(3);
  });

  it("says a call has no price or time instead of showing zero", () => {
    const markup = renderToStaticMarkup(<Traces summary={SUMMARY} />);
    expect(markup.match(/>—</g)).toHaveLength(2);
  });

  it("says when there are no calls yet", () => {
    const markup = renderToStaticMarkup(
      <Traces
        summary={{
          totals: {
            calls: 0,
            errors: 0,
            dollars: 0,
            cached: 0,
            p50: null,
            p95: null,
          },
          tenants: [],
          prompts: [],
          latest: [],
        }}
      />,
    );
    expect(markup).toContain("No model calls");
  });
});
