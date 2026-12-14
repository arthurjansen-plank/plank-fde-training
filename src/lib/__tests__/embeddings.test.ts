import { describe, expect, it, vi } from "vitest";

import {
  EMBEDDING_DIMENSIONS,
  VOYAGE_BATCH,
  VOYAGE_MODEL,
  voyage,
} from "@/lib/embeddings";

// Voyage AI's embedder against a scripted fetch: nothing leaves the test.

const vectorOf = (n: number) => Array(EMBEDDING_DIMENSIONS).fill(n);

// Answers each request with one vector per input, numbered from `first`,
// listed in reverse to check the embedder puts them back in order.
function scriptedFetch() {
  let first = 0;
  return vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
    const { input } = JSON.parse(String(init?.body)) as { input: string[] };
    const data = input.map((_, index) => ({
      index,
      embedding: vectorOf(first + index),
    }));
    first += input.length;
    return Response.json({ data: data.reverse() });
  });
}

describe("voyage", () => {
  it("asks for voyage-3.5 vectors of 1024 numbers, as documents or a query", async () => {
    const fetchFn = scriptedFetch();
    const embedder = voyage("key-123", fetchFn);
    expect(embedder.model).toBe(VOYAGE_MODEL);
    const [vector] = await embedder.embed(
      ["How long do refunds take?"],
      "query",
    );
    expect(vector).toHaveLength(EMBEDDING_DIMENSIONS);

    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe("https://api.voyageai.com/v1/embeddings");
    expect(new Headers(init?.headers).get("authorization")).toBe(
      "Bearer key-123",
    );
    expect(JSON.parse(String(init?.body))).toEqual({
      input: ["How long do refunds take?"],
      model: "voyage-3.5",
      input_type: "query",
      output_dimension: 1024,
    });
  });

  it("sends texts in batches and returns the vectors in the texts' order", async () => {
    const fetchFn = scriptedFetch();
    const texts = Array.from({ length: VOYAGE_BATCH + 5 }, (_, i) => `t${i}`);
    const vectors = await voyage("k", fetchFn).embed(texts, "document");
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(vectors).toHaveLength(texts.length);
    expect(vectors.map((v) => v[0])).toEqual(texts.map((_, i) => i));
  });

  it("fails with the status only when Voyage refuses", async () => {
    const fetchFn = vi.fn(async () =>
      Response.json({ detail: "bad key k-secret" }, { status: 401 }),
    );
    const failure = voyage("k-secret", fetchFn).embed(["x"], "query");
    await expect(failure).rejects.toThrow("Voyage AI answered 401");
    await expect(failure).rejects.not.toThrow(/secret/);
  });

  it("fails on vectors of the wrong size", async () => {
    const fetchFn = vi.fn(async () =>
      Response.json({ data: [{ index: 0, embedding: [1, 2, 3] }] }),
    );
    await expect(voyage("k", fetchFn).embed(["x"], "query")).rejects.toThrow();
  });
});
