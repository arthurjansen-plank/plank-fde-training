import { readFile } from "node:fs/promises";
import path from "node:path";

import { z } from "zod";

// The questions every framework runs in the comparison, each with the
// knowledge base document that answers it, so their numbers compare like
// with like.

const TOPICS_FILE = path.resolve("content", "eval", "topics.json");

const Topic = z.strictObject({
  id: z.string().trim().min(1),
  question: z.string().trim().min(1),
  // A document's "<section>/<slug>", such as "policies/refunds".
  source: z.string().trim().min(1),
});
export type Topic = z.infer<typeof Topic>;

export async function loadTopics(): Promise<Topic[]> {
  return z.array(Topic).parse(JSON.parse(await readFile(TOPICS_FILE, "utf8")));
}
