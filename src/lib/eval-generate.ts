import { generateText, type LanguageModel, Output } from "ai";
import { z } from "zod";

import { type DocumentKind, KINDS, schemas } from "@/lib/document-model";
import { type GoldenCase, type IntakeCase } from "@/lib/eval";
import { type ExpectedDocument } from "@/lib/extract-eval";
import { type KnowledgeDocument } from "@/lib/knowledge";
import { PRIORITIES, TEAMS } from "@/lib/request-model";
import { customer } from "@/lib/customer";

// Candidate cases for the evals, for a person to review before any is kept
// (`npm run eval:generate`). Nothing here writes to content/eval/: the
// candidates go to content/eval/candidates/, which git ignores.

export const CANDIDATES_DIR = "content/eval/candidates";

// Takes from each group in turn: the first of each, then the second…
export function inTurn<T>(groups: T[][], count: number): T[] {
  const picked: T[] = [];
  for (let round = 0; picked.length < count; round++) {
    const before = picked.length;
    for (const group of groups)
      if (round < group.length && picked.length < count)
        picked.push(group[round]);
    if (picked.length === before) break;
  }
  return picked;
}

// --- chat --------------------------------------------------------------------

const ChatDraft = z.object({
  question: z
    .string()
    .describe("A question an employee would ask that this document answers."),
  criteria: z
    .array(z.string())
    .min(1)
    .max(3)
    .describe(
      "What a good reply must say, each with the fact from the document, the last one naming the document by its path.",
    ),
  mustNotContain: z
    .array(z.string())
    .min(1)
    .max(3)
    .describe(
      "Whole wrong claims no correct reply could contain, such as a wrong amount stated as fact.",
    ),
});

const CHAT_RULES = `You write one test case for WorkBot, a company assistant that answers employees from company documents. Read the document and write a question it answers, the criteria a good reply meets (with the facts in them: the grader knows nothing else), and phrases no correct reply could contain. Only use facts the document states plainly.`;

// One case per document: a question it answers, graded on its facts.
export async function chatCandidates(
  docs: KnowledgeDocument[],
  count: number,
  model: LanguageModel,
): Promise<GoldenCase[]> {
  const sections = [...new Set(docs.map((doc) => doc.section))];
  const bySection = sections.map((section) =>
    docs.filter((doc) => doc.section === section),
  );
  return Promise.all(
    inTurn(bySection, count).map(async (doc) => {
      const { output } = await generateText({
        model,
        instructions: CHAT_RULES,
        prompt: JSON.stringify({ path: doc.path, document: doc.body }),
        output: Output.object({ schema: ChatDraft }),
        maxOutputTokens: 1_000,
      });
      return {
        id: `gen-${doc.section}-${doc.slug}`,
        kind: "answer" as const,
        source: "synthetic" as const,
        smoke: false,
        ...output,
      };
    }),
  );
}

// --- triage ------------------------------------------------------------------

export const RequestRow = z.object({
  id: z.string(),
  title: z.string(),
  details: z.string(),
  team: z.enum(TEAMS),
  priority: z.enum(PRIORITIES),
});
export type RequestRow = z.infer<typeof RequestRow>;

// Real requests as messages, labeled with the team and priority a person
// gave them: one per team and priority in turn, the newest first.
export function triageCandidates(
  requests: RequestRow[],
  count: number,
): IntakeCase[] {
  const groups = TEAMS.flatMap((team) =>
    PRIORITIES.map((priority) =>
      requests.filter((r) => r.team === team && r.priority === priority),
    ),
  );
  return inTurn(groups, count).map((r) => ({
    id: `trace-${r.id.slice(0, 8)}`,
    message: r.details ? `${r.title}\n\n${r.details}` : r.title,
    team: r.team,
    priority: r.priority,
    source: "trace" as const,
    smoke: false,
  }));
}

// --- extract -----------------------------------------------------------------

// The record's plain values by path ("dates.due"), lists left out: what the
// eval scores is a field a document states once.
export function leafFields(
  value: unknown,
  prefix = "",
): Record<string, string | number> {
  if (typeof value === "string" || typeof value === "number")
    return prefix ? { [prefix.slice(0, -1)]: value } : {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.assign(
    {},
    ...Object.entries(value).map(([key, child]) =>
      leafFields(child, `${prefix}${key}.`),
    ),
  );
}

const RECORD_RULES = (kind: DocumentKind) =>
  `Invent one realistic, complete ${kind} for ${customer.company.is}, with every field filled. Dates are ISO (2026-12-31), amounts are numbers.`;

const HTML_RULES = `Write the document below as one self-contained HTML page, as a person would see it: every value in the record appears once, in its natural place, and nothing else that looks like a field. Answer with the HTML only.`;

export type DocumentCandidate = ExpectedDocument & { html: string };

// Complete documents of each kind in turn: the model invents the record,
// then writes the page that states it; the expected fields are the record's.
export async function extractCandidates(
  count: number,
  model: LanguageModel,
): Promise<DocumentCandidate[]> {
  const kinds = inTurn(
    KINDS.map((kind) => Array.from({ length: count }, () => kind)),
    count,
  );
  return Promise.all(
    kinds.map(async (kind, i) => {
      const { output: record } = await generateText({
        model,
        instructions: RECORD_RULES(kind),
        prompt: `A ${kind}, number ${i + 1}.`,
        output: Output.object({ schema: schemas[kind] }),
        maxOutputTokens: 2_000,
      });
      const { text: html } = await generateText({
        model,
        instructions: HTML_RULES,
        prompt: JSON.stringify(record),
        maxOutputTokens: 4_000,
      });
      return {
        file: `gen-${kind}-${i + 1}.html`,
        kind,
        source: "synthetic" as const,
        smoke: false,
        // Every plain field: the reviewer drops what the page doesn't state plainly.
        fields: leafFields(record),
        html: html.replace(/^```html\s*|```\s*$/g, "").trim(),
      };
    }),
  );
}
