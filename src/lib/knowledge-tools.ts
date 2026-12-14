import { z } from "zod";

import { getPolicy, listPolicies, searchPolicies } from "@/lib/policies";
import { tool } from "@/lib/tools";

// The knowledge base tools: search Fieldstone Supply's policies, then read
// one in full. Shared by every agent that answers from company policy (the
// investigation agent, the reply pipeline's researcher), so each one sees
// the same names, descriptions and results.

export const searchKnowledgeBase = tool({
  name: "search_knowledge_base",
  description:
    "Searches Fieldstone Supply's company policies for the words of a question and returns the matching policies, best first, with their matching lines. Call it first for any question, before reading a policy or searching the web.",
  input: z.object({
    query: z
      .string()
      .min(1)
      .max(200)
      .describe("The question or its key words, e.g. 'refund approval limit'."),
  }),
  async run({ query }) {
    const matches = await searchPolicies(query);
    if (matches.length === 0) {
      return `No policy matches "${query}". Try other words; if the question is outside company policy, say so or search the web.`;
    }
    return matches
      .slice(0, 5)
      .map(
        (m) =>
          `${m.slug}: ${m.title} (score ${m.score})\n${m.lines.map((l) => `  ${l}`).join("\n")}`,
      )
      .join("\n\n");
  },
});

export const readPolicy = tool({
  name: "read_policy",
  description:
    "Reads one company policy in full, by its slug (such as 'refunds'). Call it on a policy search_knowledge_base found, before you rely on or cite it.",
  input: z.object({
    slug: z
      .string()
      .min(1)
      .max(80)
      .describe("The policy's slug, e.g. 'refunds'."),
  }),
  async run({ slug }) {
    const policy = await getPolicy(slug);
    if (!policy) {
      const known = (await listPolicies()).map((p) => p.slug).join(", ");
      throw new Error(
        `There is no policy "${slug}". The policies are: ${known}.`,
      );
    }
    return `# ${policy.title} (${policy.slug})\nOwner: ${policy.owner}. Updated: ${policy.updated}.\n\n${policy.body}`;
  },
});
