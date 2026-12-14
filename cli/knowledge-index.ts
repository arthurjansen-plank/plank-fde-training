// Rebuilds the knowledge base's search index:
//   npm run knowledge:index
// Every ## section of content/knowledge/ becomes a row of the chunks table,
// with its words, and with a Voyage AI embedding when VOYAGE_API_KEY is set
// (src/lib/embeddings.ts). find() also builds it on its own the first time
// it sees an empty table; run this after changing a document.

import { embedder } from "@/lib/embeddings";
import { indexKnowledge } from "@/lib/knowledge";

async function main() {
  const started = Date.now();
  const report = await indexKnowledge(embedder());
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  console.log(
    `Indexed ${report.documents} documents into ${report.chunks} chunks, ${
      report.model
        ? `with ${report.model} embeddings`
        : "words only (no VOYAGE_API_KEY)"
    }, in ${seconds}s.`,
  );
  // The database connection would keep the process alive.
  process.exit(0);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
