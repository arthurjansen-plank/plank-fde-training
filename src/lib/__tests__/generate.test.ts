import { describe, expect, it } from "vitest";

import { mockModel } from "@/test/mock-model";

import {
  GENERATE_RULES,
  generateInstructions,
  generatePrompt,
  streamPage,
} from "../generate";
import type { RequestSummary } from "../requests";
import type { ReplyCost } from "../web-chat";

const summary: RequestSummary = {
  total: 3,
  byStatus: { open: 2, in_progress: 0, done: 1 },
  byTeam: { operations: 2, finance: 1, support: 0 },
  byPriority: { low: 1, medium: 0, high: 2 },
  latest: [
    {
      id: "00000000-0000-4000-8000-000000000001",
      title: "Renew the office lease",
      details: "",
      team: "operations",
      priority: "high",
      status: "open",
      createdAt: "2026-12-10T12:00:00.000Z",
    },
  ],
};

const PATCHES = [
  '{"op":"add","path":"/root","value":"page"}',
  '{"op":"add","path":"/elements/page","value":{"type":"Page","props":{"title":"Requests","description":null},"children":[]}}',
];

const spec = {
  root: "page",
  elements: {
    page: { type: "Page", props: { title: "Requests" }, children: [] },
  },
};

describe("generateInstructions", () => {
  it("holds the catalog, WorkBot's rules and the data as JSON", () => {
    const text = generateInstructions(summary);
    expect(text).toContain("BarChart");
    expect(text).toContain("submit_request");
    for (const rule of GENERATE_RULES) expect(text).toContain(rule);
    expect(text).toContain("never invent figures");
    expect(text).toContain(JSON.stringify(summary));
  });
});

describe("generatePrompt", () => {
  it("is the description alone for a new page", () => {
    const text = generatePrompt("Show open requests by team");
    expect(text).toContain("Show open requests by team");
    expect(text).not.toContain("CURRENT UI STATE");
  });

  it("includes the page on screen for an edit", () => {
    const text = generatePrompt("Add a chart", spec);
    expect(text).toContain("Add a chart");
    expect(text).toContain('"root": "page"');
    expect(text).toContain("CURRENT UI STATE");
  });
});

describe("streamPage", () => {
  it("streams the model's patches as plain text, the first setting /root", async () => {
    const model = mockModel({ text: `${PATCHES.join("\n")}\n` });
    const res = streamPage({ prompt: "A dashboard", summary, model });
    expect(res.headers.get("content-type")).toContain("text/plain");

    const lines = (await res.text()).trim().split("\n");
    expect(lines).toEqual(PATCHES);
    expect(JSON.parse(lines[0])).toMatchObject({ op: "add", path: "/root" });
  });

  it("sends the instructions with the data, and the description, to the model", async () => {
    const model = mockModel({ text: PATCHES[0] });
    await streamPage({
      prompt: "Add a chart",
      currentSpec: spec,
      summary,
      model,
    }).text();

    const [system, user] = model.doStreamCalls[0].prompt;
    expect(system).toMatchObject({ role: "system" });
    expect(JSON.stringify(system)).toContain("Renew the office lease");
    expect(JSON.stringify(user)).toContain("Add a chart");
    expect(JSON.stringify(user)).toContain("Requests");
    expect(model.doStreamCalls[0].maxOutputTokens).toBe(8_000);
  });

  it("reports what the page cost", async () => {
    const costs: ReplyCost[] = [];
    await streamPage({
      prompt: "A dashboard",
      summary,
      model: mockModel({ text: PATCHES[0] }),
      onCost: (cost) => costs.push(cost),
    }).text();
    expect(costs).toEqual([
      expect.objectContaining({
        conversationId: "generate",
        inputTokens: 10,
        outputTokens: 5,
      }),
    ]);
  });
});
