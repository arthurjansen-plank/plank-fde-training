import { compileSpecStream, type Spec } from "@json-render/core";
import { describe, expect, it } from "vitest";

import { catalog } from "../catalog";
import { streamPage } from "../generate";
import { createRequest, requestSummary } from "../requests";
import { aiModel } from "@/lib/routing";
import { type ReplyCost } from "../web-chat";

// A generated page on the real API: run with npm run test:live, never npm
// test. The requests live in the in-memory Postgres of the live suite.

const MODEL = "claude-haiku-5-5";

describe("streamPage() on the real API", () => {
  it(`${MODEL} builds a dashboard from the live requests`, async () => {
    const request = await createRequest({
      title: "Replace the broken badge reader",
      team: "operations",
      priority: "high",
    });
    await createRequest({ title: "Close the November books", team: "finance" });

    const costs: ReplyCost[] = [];
    const text = await streamPage({
      prompt:
        "An operations dashboard: open requests by team as a chart, and a table of the latest requests with their titles.",
      summary: await requestSummary(),
      model: aiModel("anthropic", MODEL),
      onCost: (cost) => costs.push(cost),
    }).text();

    const first = JSON.parse(text.trim().split("\n")[0]);
    expect(first).toMatchObject({ op: "add", path: "/root" });

    const spec = compileSpecStream<Spec & Record<string, unknown>>(text);
    const types = Object.values(spec.elements).map((e) => e.type);
    console.info("elements:", types.join(", "), "| cost:", costs[0]?.dollars);
    expect(spec.elements[spec.root]?.type).toBe("Page");
    expect(types.some((t) => /Chart|Table/.test(t))).toBe(true);
    expect(text).toContain(request.title);
    expect(catalog.validate(spec).success).toBe(true);
  });
});
