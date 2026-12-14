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
// Texts per request: Voyage takes up to 1,000; smaller batches keep each
// request well under its token limit.
export const VOYAGE_BATCH = 128;
const TIMEOUT_MS = 30_000;

const VoyageResponse = z.object({
  data: z.array(
    z.object({
      index: z.number().int(),
      embedding: z.array(z.number()).length(EMBEDDING_DIMENSIONS),
    }),
  ),
});

// Voyage AI's embedder, over its HTTP API. fetchFn is replaced in tests.
export function voyage(
  apiKey: string,
  fetchFn: typeof fetch = fetch,
): Embedder {
  async function batch(texts: string[], kind: EmbedKind): Promise<number[][]> {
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
      for (let i = 0; i < texts.length; i += VOYAGE_BATCH) {
        vectors.push(...(await batch(texts.slice(i, i + VOYAGE_BATCH), kind)));
      }
      return vectors;
    },
  };
}

// The app's embedder: Voyage AI when its key is set, otherwise none.
export function embedder(): Embedder | undefined {
  return config.voyageApiKey ? voyage(config.voyageApiKey) : undefined;
}
