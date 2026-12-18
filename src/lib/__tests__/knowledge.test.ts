import { describe, expect, it, vi } from "vitest";

import { query } from "@/lib/db";
import { EMBEDDING_DIMENSIONS, type Embedder } from "@/lib/embeddings";
import {
  chunksOf,
  contextOf,
  find,
  getDocument,
  grep,
  indexKnowledge,
  isDocumentFile,
  listDocuments,
  parseDocument,
  parsePath,
  queryWords,
} from "@/lib/knowledge";

const valid = `---
title: Using the billing tool
summary: How support issues a refund.
owner: Support
updated: 2026-11-20
---

## Issuing a refund in the billing tool

Open the payment.
`;

describe("parsePath", () => {
  it("splits a section and a slug", () => {
    expect(parsePath("manuals/billing-tool")).toEqual({
      section: "manuals",
      slug: "billing-tool",
    });
  });

  it("refuses unknown sections, bad slugs and anything that leaves the folder", () => {
    for (const bad of [
      "drafts/notes",
      "manuals/Billing_Tool",
      "manuals",
      "manuals/a/b",
      "../package",
      "policies/../../package",
      "",
    ]) {
      expect(parsePath(bad), bad).toBeNull();
    }
  });
});

describe("parseDocument", () => {
  it("reads the front matter, the section and the body", () => {
    expect(parseDocument("manuals/billing-tool", valid)).toEqual({
      path: "manuals/billing-tool",
      section: "manuals",
      slug: "billing-tool",
      title: "Using the billing tool",
      summary: "How support issues a refund.",
      owner: "Support",
      updated: "2026-11-20",
      body: "## Issuing a refund in the billing tool\n\nOpen the payment.",
    });
  });

  it("names the file when the path or the front matter is wrong", () => {
    expect(() => parseDocument("drafts/x", valid)).toThrow(
      "content/knowledge/drafts/x.md: the file must sit in a section folder",
    );
    expect(() => parseDocument("it/vpn", "## No front matter")).toThrow(
      "content/knowledge/it/vpn.md: front matter between --- lines is missing",
    );
    expect(() =>
      parseDocument("it/vpn", valid.replace("owner: Support\n", "")),
    ).toThrow(/owner/);
  });
});

describe("isDocumentFile", () => {
  it("takes Markdown files but not the instructions", () => {
    expect(isDocumentFile("vpn.md")).toBe(true);
    expect(isDocumentFile("AGENTS.md")).toBe(false);
    expect(isDocumentFile("CLAUDE.md")).toBe(false);
    expect(isDocumentFile("notes.txt")).toBe(false);
  });
});

// These read the real files in content/knowledge/.
describe("listDocuments and getDocument", () => {
  it("lists only the sections asked for, without bodies", async () => {
    const docs = await listDocuments(["faq", "policies"]);
    expect(new Set(docs.map((d) => d.section))).toEqual(
      new Set(["policies", "faq"]),
    );
    // Sections keep their order (policies before faq), titles sorted in each.
    expect(docs[0].section).toBe("policies");
    expect(docs.at(-1)!.section).toBe("faq");
    expect(docs[0]).not.toHaveProperty("body");
  });

  it("reads one document with its body, or null", async () => {
    const vpn = await getDocument("it/vpn");
    expect(vpn?.title).toBe("Connecting to the company VPN");
    expect(vpn?.body).toContain("## When the VPN is required");
    expect(await getDocument("it/no-such-guide")).toBeNull();
    expect(await getDocument("../package")).toBeNull();
  });
});

// ── Chunks, the index and search ─────────────────────────────────────────
// These run real SQL on the in-memory Postgres (PGlite, with pgvector) of
// vitest.config.mts, over the real documents.

// An embedder that puts every text mentioning the VPN at one point and
// everything else at another, so the nearest chunks are easy to predict.
function fakeEmbedder(model = "fake-1") {
  const at = (dim: number) =>
    Array.from({ length: EMBEDDING_DIMENSIONS }, (_, i) => (i === dim ? 1 : 0));
  const embed = vi.fn(async (texts: string[]) =>
    texts.map((t) => (/\bvpn\b/i.test(t) ? at(0) : at(1))),
  );
  return { model, embed } satisfies Embedder;
}

describe("chunksOf", () => {
  it("makes one chunk per ## section, with the title and heading", async () => {
    const refunds = (await getDocument("policies/refunds"))!;
    const chunks = chunksOf(refunds);
    expect(chunks.map((c) => c.id)).toEqual([
      "policies/refunds#who-can-refund-what",
      "policies/refunds#how-to-refund",
      "policies/refunds#what-we-don-t-refund",
    ]);
    expect(chunks[0]).toMatchObject({
      path: "policies/refunds",
      section: "policies",
      title: "Refunds",
      heading: "Who can refund what",
    });
    expect(chunks[0].text).toContain("US$200");
    expect(chunks[0].text).not.toContain("##");
    expect(contextOf(chunks[0])).toMatch(/^Refunds: Who can refund what\n\n/);
  });

  it("keeps text before the first heading under the document's title", () => {
    const doc = parseDocument(
      "faq/x",
      valid.replace("## Issuing", "Intro.\n\n## Issuing"),
    );
    expect(chunksOf(doc).map((c) => c.id)).toEqual([
      "faq/x#using-the-billing-tool",
      "faq/x#issuing-a-refund-in-the-billing-tool",
    ]);
  });
});

describe("queryWords", () => {
  it("keeps meaningful words and numbers, without stopwords", () => {
    expect(queryWords("How long do I have to return a $60 item?")).toEqual([
      "long",
      "return",
      "60",
      "item",
    ]);
  });
});

describe("indexKnowledge", () => {
  it("indexes every chunk of the 52 documents, words only without an embedder", async () => {
    const docs = await listDocuments();
    const all = await Promise.all(
      docs.map(async (d) => (await getDocument(d.path))!),
    );
    const report = await indexKnowledge();
    expect(report).toEqual({
      documents: 52,
      chunks: all.flatMap(chunksOf).length,
      model: undefined,
    });
    const [row] = await query(
      "SELECT count(*)::int AS n, count(embedding)::int AS embedded FROM chunks",
    );
    expect(row).toEqual({ n: report.chunks, embedded: 0 });
  });
});

describe("find by words", () => {
  it("puts the refunds policy first for a refund question", async () => {
    await indexKnowledge();
    const { mode, hits } = await find(
      "Who can approve a refund over $1,000?",
      undefined,
    );
    expect(mode).toBe("words");
    expect(hits[0].id).toBe("policies/refunds#who-can-refund-what");
    expect(hits[0].score).toBeGreaterThan(0);
    expect(hits[0].score).toBeLessThanOrEqual(1);
    expect(hits.length).toBeLessThanOrEqual(10);
  });

  it("searches only the sections it is given", async () => {
    const all = await find("Connecting to the VPN", undefined);
    expect(all.hits.some((h) => h.section === "it")).toBe(true);
    const customer = await find("Connecting to the VPN", undefined, [
      "faq",
      "policies",
    ]);
    expect(customer.hits.length).toBeGreaterThan(0);
    expect(
      customer.hits.every((h) => ["faq", "policies"].includes(h.section)),
    ).toBe(true);
  });

  it("builds the index on the first search over an empty table", async () => {
    await query("DELETE FROM chunks");
    const { hits } = await find("vacation days per year", undefined);
    expect(hits[0].path).toBe("policies/time-off");
  });

  it("finds nothing for a question with no searchable words", async () => {
    expect(await find("how do I?", undefined)).toEqual({
      mode: "words",
      hits: [],
    });
  });
});

describe("find by meaning", () => {
  it("falls back to words when the index was built without embeddings", async () => {
    await indexKnowledge();
    const embedder = fakeEmbedder();
    const { mode, hits } = await find("Who can approve a refund?", embedder);
    expect(mode).toBe("words");
    expect(hits[0].path).toBe("policies/refunds");
    expect(embedder.embed).not.toHaveBeenCalled();
  });

  it("ranks by cosine distance when the chunks carry the embedder's vectors", async () => {
    const embedder = fakeEmbedder();
    expect((await indexKnowledge(embedder)).model).toBe("fake-1");
    const { mode, hits } = await find("vpn", embedder);
    expect(mode).toBe("meaning");
    expect(embedder.embed).toHaveBeenLastCalledWith(["vpn"], "query");
    expect(hits[0].score).toBe(1);
    expect(hits[0].text + hits[0].title + hits[0].heading).toMatch(/vpn/i);
    expect(hits).toHaveLength(10);
  });

  it("keeps the section filter by meaning too", async () => {
    const { hits } = await find("vpn", fakeEmbedder(), ["it"]);
    expect(hits.every((h) => h.section === "it")).toBe(true);
    const faq = await find("vpn", fakeEmbedder(), ["faq"]);
    expect(faq.hits.every((h) => h.section === "faq")).toBe(true);
  });

  it("searches by words when the embedder fails on the question", async () => {
    const embedder = fakeEmbedder();
    embedder.embed.mockRejectedValueOnce(new Error("Voyage AI answered 429"));
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const { mode, hits } = await find("Who can approve a refund?", embedder);
    expect(mode).toBe("words");
    expect(hits[0].path).toBe("policies/refunds");
    expect(quiet).toHaveBeenCalledOnce();
    quiet.mockRestore();
  });

  it("uses words when the embedder is a different model from the index", async () => {
    const { mode } = await find("vpn", fakeEmbedder("other-model"));
    expect(mode).toBe("words");
    await indexKnowledge(); // leave a words-only index for the other files
  });
});

describe("grep", () => {
  it("finds an exact figure in the raw text, with its heading and line", async () => {
    const matches = await grep(String.raw`US\$200\b`);
    const refund = matches.find((m) => m.path === "policies/refunds");
    expect(refund).toMatchObject({ heading: "Who can refund what" });
    expect(refund?.text).toContain("**US$200** per order");
    expect(refund?.line).toBeGreaterThan(1);
  });

  it("searches one document, and nothing outside the allowed sections", async () => {
    const vpn = await grep("fieldlink", "it/vpn");
    expect(vpn.length).toBeGreaterThan(0);
    expect(vpn.every((m) => m.path === "it/vpn")).toBe(true);
    expect(await grep("fieldlink", "it/vpn", ["faq", "policies"])).toEqual([]);
    expect(await grep("fieldlink", undefined, ["faq", "policies"])).toEqual([]);
    expect(await grep("fieldlink", "../package")).toEqual([]);
  });

  it("rejects a pattern that is not a regular expression", async () => {
    await expect(grep("US$(200")).rejects.toThrow(
      /not a valid regular expression/,
    );
  });
});

describe("grep's regex engine", () => {
  it("takes the patterns a model writes", async () => {
    for (const pattern of [
      String.raw`US\$200\b`,
      "[0-9]+ days",
      "^## (How|Why)",
      "(?:refund|return)s? policy",
    ]) {
      await expect(grep(pattern), pattern).resolves.toBeInstanceOf(Array);
    }
    expect((await grep("(?:restocking|restock) fee")).length).toBeGreaterThan(
      0,
    );
  });

  it("runs patterns that hang JavaScript's RegExp in linear time", async () => {
    // Each would backtrack for hours on a long line of a's with RegExp.
    const started = Date.now();
    for (const pattern of [
      "(a+)+$",
      "(a|aa)*c",
      "a*a*a*a*a*a*a*a*a*a*b",
      String.raw`(\w+\s?)+$`,
    ]) {
      await grep(pattern);
    }
    expect(Date.now() - started).toBeLessThan(5_000);
  });

  it("refuses backreferences and lookarounds as invalid", async () => {
    await expect(grep(String.raw`(a)\1`)).rejects.toThrow(
      /not a valid regular expression/,
    );
    await expect(grep("(?=a)b")).rejects.toThrow(
      /not a valid regular expression/,
    );
  });
});
