import { describe, expect, it } from "vitest";

import { newNotebook, researchTools } from "@/lib/frameworks/tools";
import { getDocument } from "@/lib/knowledge";

function setup() {
  const notebook = newNotebook();
  const tools = researchTools(notebook, { embedder: null });
  const run = (name: string, input: Record<string, unknown>) =>
    tools.find((t) => t.name === name)!.run(input);
  return { notebook, tools, run };
}

describe("researchTools", () => {
  it("gives the 4 research tools and an empty notebook", () => {
    const { notebook, tools } = setup();
    expect(tools.map((t) => t.name)).toEqual([
      "web_search",
      "read_url",
      "save_finding",
      "write_report",
    ]);
    expect(notebook).toEqual({ findings: [], report: null });
  });

  it("searches the knowledge base without a key, and reads what it finds", async () => {
    const { notebook, run } = setup();
    const found = await run("web_search", { query: "refund" });
    expect(found).toContain("knowledge://policies/refunds");
    const address = /knowledge:\/\/\S+/.exec(found)![0];
    const text = await run("read_url", { url: address });
    const policy = (await getDocument("policies/refunds"))!;
    expect(text).toContain(policy.title);
    expect(text).toContain(policy.body);

    await run("save_finding", { text: "A fact.", source: address });
    await run("write_report", { report: "The report." });
    expect(notebook).toEqual({
      findings: [{ text: "A fact.", source: address }],
      report: "The report.",
    });
  });

  it("returns at most 5 hits, each with its title and heading", async () => {
    const { run } = setup();
    const found = await run("web_search", { query: "refund" });
    expect(found.match(/knowledge:\/\//g)).toHaveLength(5);
    expect(found).toMatch(/^1\. .+ › .+$/m);
  });

  it("says so when an address names no document", async () => {
    const { run } = setup();
    for (const url of [
      "knowledge://policies/nothing",
      "knowledge://../package",
    ]) {
      expect(await run("read_url", { url })).toBe(`No such document: ${url}`);
    }
  });

  it("reads any other address as a web page", async () => {
    const { run } = setup();
    await expect(
      run("read_url", { url: "http://localhost/secret" }),
    ).rejects.toThrow();
  });

  it("searches the web with a Brave key", async () => {
    const tools = researchTools(newNotebook(), {
      braveSearchKey: "test-key",
      fetch: async () =>
        Response.json({
          web: {
            results: [
              { title: "A page", url: "https://example.com", description: "x" },
            ],
          },
        }),
    });
    const found = await tools[0].run({ query: "refund" });
    expect(found).toContain("https://example.com");
  });
});
