import { describe, expect, it } from "vitest";

import { loadTopics } from "@/lib/frameworks/topics";
import { find, getDocument } from "@/lib/knowledge";

// Real SQL on the in-memory Postgres (PGlite) of vitest.config.mts, by words.
describe("loadTopics", () => {
  it("has 5 topics the knowledge base answers", async () => {
    const topics = await loadTopics();

    expect(topics).toHaveLength(5);
    expect(new Set(topics.map((t) => t.id)).size).toBe(5);
    expect(topics.map((t) => t.id)).toContain("refunds");
    for (const { question, source } of topics) {
      expect(await getDocument(source), source).not.toBeNull();
      const { hits } = await find(question, undefined);
      expect(
        hits.slice(0, 5).map((h) => h.path),
        question,
      ).toContain(source);
    }
  }, 30_000);
});
