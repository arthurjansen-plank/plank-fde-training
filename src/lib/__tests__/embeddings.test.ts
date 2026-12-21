import { describe, expect, it, vi } from "vitest";

import {
  batchesOf,
  EMBEDDING_DIMENSIONS,
  RETRY_BASE_MS,
  retryDelay,
  VOYAGE_BATCH,
  VOYAGE_BATCH_TOKENS,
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
    const embedder = voyage("key-123", { fetch: fetchFn });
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
    const vectors = await voyage("k", { fetch: fetchFn }).embed(
      texts,
      "document",
    );
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(vectors).toHaveLength(texts.length);
    expect(vectors.map((v) => v[0])).toEqual(texts.map((_, i) => i));
  });

  it("fails with the status only when Voyage refuses", async () => {
    const fetchFn = vi.fn(async () =>
      Response.json({ detail: "bad key k-secret" }, { status: 401 }),
    );
    const failure = voyage("k-secret", { fetch: fetchFn }).embed(
      ["x"],
      "query",
    );
    await expect(failure).rejects.toThrow("Voyage AI answered 401");
    await expect(failure).rejects.not.toThrow(/secret/);
  });

  it("fails on vectors of the wrong size", async () => {
    const fetchFn = vi.fn(async () =>
      Response.json({ data: [{ index: 0, embedding: [1, 2, 3] }] }),
    );
    await expect(
      voyage("k", { fetch: fetchFn }).embed(["x"], "query"),
    ).rejects.toThrow();
  });
});

describe("batchesOf", () => {
  it("cuts batches at 128 texts or about 6,000 tokens, keeping the order", () => {
    const small = Array.from({ length: 130 }, (_, i) => `t${i}`);
    expect(batchesOf(small).map((b) => b.length)).toEqual([VOYAGE_BATCH, 2]);

    // 3 characters a token: 3 texts of 2,500 tokens fill 2 batches.
    const big = Array.from({ length: 3 }, () => "x".repeat(7_500));
    expect(batchesOf(big).map((b) => b.length)).toEqual([2, 1]);
    expect(VOYAGE_BATCH_TOKENS).toBe(6_000);

    // A text over the limit still goes, alone.
    expect(batchesOf(["x".repeat(30_000), "y"]).map((b) => b.length)).toEqual([
      1, 1,
    ]);
  });
});

describe("retryDelay", () => {
  const delay = (retryAfter?: string, now?: number) => {
    const headers = new Headers();
    if (retryAfter !== undefined) headers.set("retry-after", retryAfter);
    return retryDelay(new Response(null, { status: 429, headers }), 2, now);
  };
  const now = Date.parse("2026-01-05T12:00:00.500Z");

  it("waits until a Retry-After date", () => {
    const ms = delay(new Date(Date.now() + 30_000).toUTCString());
    expect(ms).toBeGreaterThanOrEqual(29_000);
    expect(ms).toBeLessThanOrEqual(30_000);
  });

  it("reads each HTTP date format as UTC, never below 0", () => {
    expect(delay("Mon, 05 Jan 2026 12:00:30 GMT", now)).toBe(29_500);
    expect(delay("Monday, 05-Jan-26 12:00:30 GMT", now)).toBe(29_500);
    expect(delay("Mon Jan  5 12:00:30 2026", now)).toBe(29_500);
    expect(delay("Mon, 05 Jan 2026 11:59:00 GMT", now)).toBe(0);
  });

  it("keeps seconds, and falls back without a usable header", () => {
    expect(delay("5")).toBe(5_000);
    for (const value of [undefined, "0", "-5", "soon", "7 seconds"]) {
      expect(delay(value)).toBe(RETRY_BASE_MS * 2);
    }
  });
});

describe("voyage on 429", () => {
  const tooMany = (headers: Record<string, string> = {}) =>
    Response.json({ detail: "reduced rate limits" }, { status: 429, headers });

  it("waits and asks again, for Retry-After's seconds or 20 more each time", async () => {
    const ok = scriptedFetch();
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(tooMany({ "retry-after": "7" }))
      .mockResolvedValueOnce(tooMany())
      .mockImplementation(ok);
    const sleep = vi.fn(async () => {});
    const vectors = await voyage("k", { fetch: fetchFn, sleep }).embed(
      ["a", "b"],
      "document",
    );
    expect(vectors).toHaveLength(2);
    expect(fetchFn).toHaveBeenCalledTimes(3);
    expect(sleep.mock.calls).toEqual([[7_000], [RETRY_BASE_MS * 2]]);
  });

  it("retries a search's question only once, then fails with the status", async () => {
    const fetchFn = vi.fn(async () => tooMany());
    const sleep = vi.fn(async () => {});
    await expect(
      voyage("k", { fetch: fetchFn, sleep }).embed(["q"], "query"),
    ).rejects.toThrow("Voyage AI answered 429");
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledTimes(1);
  });
});
