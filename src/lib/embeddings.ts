import { z } from "zod";

import { config } from "@/lib/config";

// Embeddings for the knowledge base: text turned into a vector of numbers
// that sits near the vectors of texts with a similar meaning. find() ranks
// chunks by the cosine distance between the question's vector and theirs.
// Voyage AI's voyage-3.5 makes them, only when VOYAGE_API_KEY is set;
// without it, the knowledge base is searched by words only.

// The size of every vector: the chunks table's vector(1024) column.
export const EMBEDDING_DIMENSIONS = 1024;

// A document is embedded for storing, a query for searching: Voyage adds a
// different instruction to each, which makes retrieval better.
export type EmbedKind = "document" | "query";

export type Embedder = {
  // Stored with each vector: vectors from different models can't be compared.
  model: string;
  embed(texts: string[], kind: EmbedKind): Promise<number[][]>;
};

export const VOYAGE_MODEL = "voyage-3.5";
const VOYAGE_URL = "https://api.voyageai.com/v1/embeddings";
// Texts per request: Voyage takes up to 1,000 texts and 320,000 tokens. A
// batch also stops at about 6,000 tokens, so it fits the 10,000 tokens a
// minute of an account without a payment method.
export const VOYAGE_BATCH = 128;
export const VOYAGE_BATCH_TOKENS = 6_000;
const TIMEOUT_MS = 30_000;

// A rough token count: about 3 characters a token, on the high side, so a
// batch never goes over the limit it is sized for.
export const estimateTokens = (text: string) => Math.ceil(text.length / 3);

// Splits texts into batches of at most VOYAGE_BATCH texts and about
// VOYAGE_BATCH_TOKENS tokens, in order. A longer text goes alone.
export function batchesOf(texts: string[]): string[][] {
  const batches: string[][] = [];
  let current: string[] = [];
  let tokens = 0;
  for (const text of texts) {
    const size = estimateTokens(text);
    if (
      current.length > 0 &&
      (current.length >= VOYAGE_BATCH || tokens + size > VOYAGE_BATCH_TOKENS)
    ) {
      batches.push(current);
      current = [];
      tokens = 0;
    }
    current.push(text);
    tokens += size;
  }
  if (current.length > 0) batches.push(current);
  return batches;
}

// When Voyage answers 429 (too many requests or tokens this minute), wait
// and ask again: after Retry-After's seconds or at its date when it sends
// one, otherwise 20 seconds more on each try. Indexing tries up to 6 times;
// a search's question only once more, since someone is waiting for the answer.
export const RETRIES = { document: 6, query: 1 } as const;
export const RETRY_BASE_MS = 20_000;

// An HTTP date (RFC 9110) starts with the day's name and is always UTC; its
// old asctime form doesn't say so. NaN for anything else, since Date.parse
// alone reads text like "7 seconds" as a date long past.
function httpDate(value: string): number {
  if (!/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)/.test(value)) return NaN;
  return Date.parse(value.endsWith("GMT") ? value : `${value} GMT`);
}

export function retryDelay(
  response: Response,
  attempt: number,
  now = Date.now(),
): number {
  const header = response.headers.get("retry-after") ?? "";
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds > 0) return seconds * 1000;
  const date = httpDate(header);
  return Number.isNaN(date) ? RETRY_BASE_MS * attempt : Math.max(0, date - now);
}

const VoyageResponse = z.object({
  data: z.array(
    z.object({
      index: z.number().int(),
      embedding: z.array(z.number()).length(EMBEDDING_DIMENSIONS),
    }),
  ),
});

export type VoyageOptions = {
  // Replaced in tests.
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
};

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// Voyage AI's embedder, over its HTTP API.
export function voyage(apiKey: string, options: VoyageOptions = {}): Embedder {
  const fetchFn = options.fetch ?? fetch;
  const sleep = options.sleep ?? wait;

  async function request(texts: string[], kind: EmbedKind): Promise<Response> {
    for (let attempt = 1; ; attempt++) {
      const response = await fetchFn(VOYAGE_URL, {
        method: "POST",
        headers: {
          authorization: `Bearer ${apiKey}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          input: texts,
          model: VOYAGE_MODEL,
          input_type: kind,
          output_dimension: EMBEDDING_DIMENSIONS,
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.status !== 429 || attempt > RETRIES[kind]) return response;
      await sleep(retryDelay(response, attempt));
    }
  }

  async function batch(texts: string[], kind: EmbedKind): Promise<number[][]> {
    const response = await request(texts, kind);
    if (!response.ok) {
      // The status only: the body may echo the request.
      throw new Error(`Voyage AI answered ${response.status}`);
    }
    const { data } = VoyageResponse.parse(await response.json());
    if (data.length !== texts.length) {
      throw new Error(
        `Voyage AI returned ${data.length} embeddings for ${texts.length} texts`,
      );
    }
    return [...data].sort((a, b) => a.index - b.index).map((d) => d.embedding);
  }

  return {
    model: VOYAGE_MODEL,
    async embed(texts, kind) {
      const vectors: number[][] = [];
      for (const texts_ of batchesOf(texts)) {
        vectors.push(...(await batch(texts_, kind)));
      }
      return vectors;
    },
  };
}

// The app's embedder: Voyage AI when its key is set, otherwise none.
export function embedder(): Embedder | undefined {
  return config.voyageApiKey ? voyage(config.voyageApiKey) : undefined;
}

// The same embedder, waiting so its requests are at least `intervalMs`
// apart: a long batch job (the retrieval comparison) stays under an
// account's requests a minute instead of hitting 429s.
export function paced(embedder: Embedder, intervalMs: number): Embedder {
  let next = 0;
  return {
    model: embedder.model,
    async embed(texts, kind) {
      const wait = next - Date.now();
      next = Math.max(Date.now(), next) + intervalMs;
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      return embedder.embed(texts, kind);
    },
  };
}
