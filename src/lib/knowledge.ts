import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

import { parse as parseYaml } from "yaml";
import { z } from "zod";

import { query } from "@/lib/db";
import type { Embedder } from "@/lib/embeddings";

// The company knowledge base: one Markdown file per document in
// content/knowledge/<section>/<slug>.md, with YAML front matter between two
// `---` lines at the top and `##` sections below. This is the only module
// that reads those files (policies.ts is a view of its policies section). It
// checks every front matter with the schema below, so a bad file fails the
// build and the tests.
//
// It also searches them. Each ## section is one chunk, stored in the chunks
// table (schema.ts) with its document's title, so a hit is a place a person
// could open:
//   find  by meaning (cosine distance between embeddings, with pgvector) when
//         the chunks carry embeddings, otherwise by words (a tsquery);
//   grep  a regular expression over the raw text, for an exact phrase.

// Resolved from the folder Next.js and Vitest run in: the project root.
const KNOWLEDGE_DIR = path.resolve("content", "knowledge");

// The sections, each a folder. Who may read which is decided where the
// tools are built, not here.
export const SECTIONS = ["policies", "manuals", "it", "faq", "people"] as const;
export type Section = (typeof SECTIONS)[number];

// Lowercase words joined by single hyphens, such as "remote-work".
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// The front matter every document must have.
export const DocumentFrontMatter = z.strictObject({
  title: z.string().trim().min(1, "title is required"),
  summary: z.string().trim().min(1, "summary is required"),
  owner: z.string().trim().min(1, "owner is required"),
  // The day the document last changed, as YYYY-MM-DD.
  updated: z.iso.date("updated must be a date such as 2026-01-31"),
});
export type DocumentFrontMatter = z.infer<typeof DocumentFrontMatter>;

// What a listing shows: the front matter and where the document lives.
// `path` is "<section>/<slug>", such as "policies/refunds".
export type DocumentSummary = DocumentFrontMatter & {
  path: string;
  section: Section;
  slug: string;
};

// A whole document: its summary plus the Markdown body.
export type KnowledgeDocument = DocumentSummary & { body: string };

// "<section>/<slug>" split and checked, or null when it isn't one: checked
// before any file is read, so a path can never leave the folder.
export function parsePath(
  docPath: string,
): { section: Section; slug: string } | null {
  const [section, slug, ...rest] = docPath.split("/");
  if (rest.length > 0 || !slug || !SLUG.test(slug)) return null;
  if (!(SECTIONS as readonly string[]).includes(section)) return null;
  return { section: section as Section, slug };
}

const FRONT_MATTER = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;

// Splits a file into front matter and body, and validates the front matter.
// Throws an Error that names the file when something is wrong.
export function parseDocument(
  docPath: string,
  source: string,
): KnowledgeDocument {
  const file = `content/knowledge/${docPath}.md`;
  const where = parsePath(docPath);
  if (!where) {
    throw new Error(
      `${file}: the file must sit in a section folder (${SECTIONS.join(", ")}) and be named with lowercase words joined by hyphens`,
    );
  }

  const match = FRONT_MATTER.exec(source);
  if (!match) {
    throw new Error(`${file}: front matter between --- lines is missing`);
  }

  let data: unknown;
  try {
    data = parseYaml(match[1]);
  } catch (error) {
    throw new Error(`${file}: front matter is not valid YAML`, {
      cause: error,
    });
  }

  const result = DocumentFrontMatter.safeParse(data);
  if (!result.success) {
    const issues = result.error.issues
      .map(
        (issue) =>
          `${issue.path.join(".") || "front matter"}: ${issue.message}`,
      )
      .join("; ");
    throw new Error(`${file}: ${issues}`);
  }

  return {
    path: docPath,
    ...where,
    ...result.data,
    body: source.slice(match[0].length).trim(),
  };
}

// Every .md file in a section folder is a document, except CLAUDE.md: the
// instructions for writing them.
export function isDocumentFile(name: string): boolean {
  return name.endsWith(".md") && name !== "CLAUDE.md";
}

async function readDocument(docPath: string): Promise<KnowledgeDocument> {
  const source = await readFile(
    path.join(KNOWLEDGE_DIR, `${docPath}.md`),
    "utf8",
  );
  return parseDocument(docPath, source);
}

// The documents of the given sections (all of them by default), by section
// in SECTIONS order, then by title.
export async function listDocuments(
  sections: readonly Section[] = SECTIONS,
): Promise<DocumentSummary[]> {
  const lists = await Promise.all(
    SECTIONS.filter((section) => sections.includes(section)).map(
      async (section) => {
        const files = await readdir(path.join(KNOWLEDGE_DIR, section));
        const docs = await Promise.all(
          files
            .filter(isDocumentFile)
            .map((name) => readDocument(`${section}/${name.slice(0, -3)}`)),
        );
        return docs
          .map(({ path, section, slug, title, summary, owner, updated }) => ({
            path,
            section,
            slug,
            title,
            summary,
            owner,
            updated,
          }))
          .sort((a, b) => a.title.localeCompare(b.title));
      },
    ),
  );
  return lists.flat();
}

// One document by "<section>/<slug>", or null when there is none.
export async function getDocument(
  docPath: string,
): Promise<KnowledgeDocument | null> {
  if (!parsePath(docPath)) return null;
  try {
    return await readDocument(docPath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

// ── Chunks ───────────────────────────────────────────────────────────────

// One ## section of a document: the unit search returns. `id` is
// "<path>#<anchor>", such as "policies/refunds#who-can-refund-what".
export type Chunk = {
  id: string;
  path: string;
  section: Section;
  title: string;
  heading: string;
  text: string;
};

// A heading as an address: lowercase words joined by hyphens.
export function anchorOf(heading: string): string {
  return heading
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

// A document's chunks, one per ## heading, in order. Text before the first
// heading (rare) is a chunk headed by the document's title.
export function chunksOf(doc: KnowledgeDocument): Chunk[] {
  const chunks: Chunk[] = [];
  let heading = doc.title;
  let lines: string[] = [];
  const flush = () => {
    const text = lines.join("\n").trim();
    if (text) {
      chunks.push({
        id: `${doc.path}#${anchorOf(heading) || "top"}`,
        path: doc.path,
        section: doc.section,
        title: doc.title,
        heading,
        text,
      });
    }
  };
  for (const line of doc.body.split("\n")) {
    const match = /^## (.+)$/.exec(line);
    if (match) {
      flush();
      heading = match[1].trim();
      lines = [];
    } else {
      lines.push(line);
    }
  }
  flush();
  return chunks;
}

// What gets indexed and embedded for a chunk: its text with the document's
// title and the heading in front, so a section that says "within 30 days"
// still says what it is about.
export function contextOf(chunk: Chunk): string {
  return `${chunk.title}: ${chunk.heading}\n\n${chunk.text}`;
}

// ── Indexing ─────────────────────────────────────────────────────────────

export type IndexReport = {
  documents: number;
  chunks: number;
  // The embedding model, or undefined when the index has words only.
  model: string | undefined;
};

const vectorLiteral = (v: number[]) => `[${v.join(",")}]`;

// Rows per INSERT: 8 parameters each, far under Postgres's limit.
const INSERT_BATCH = 50;

// Writes every chunk of every document to the chunks table, with its words
// and, when given an embedder, its embedding; then drops rows for sections
// that no longer exist. Rows are updated in place, so a search running
// meanwhile never sees an empty table.
export async function indexKnowledge(
  embedder?: Embedder,
): Promise<IndexReport> {
  const summaries = await listDocuments();
  const docs = await Promise.all(
    summaries.map(async ({ path }) => (await getDocument(path))!),
  );
  const chunks = docs.flatMap(chunksOf);
  const vectors = embedder
    ? await embedder.embed(chunks.map(contextOf), "document")
    : undefined;

  for (let start = 0; start < chunks.length; start += INSERT_BATCH) {
    const params: unknown[] = [];
    const rows = chunks.slice(start, start + INSERT_BATCH).map((chunk, i) => {
      const vector = vectors?.[start + i];
      params.push(
        chunk.id,
        chunk.path,
        chunk.section,
        chunk.title,
        chunk.heading,
        chunk.text,
        vector ? vectorLiteral(vector) : null,
        vector ? embedder!.model : null,
      );
      const n = params.length - 8;
      return `($${n + 1}, $${n + 2}, $${n + 3}, $${n + 4}, $${n + 5}, $${n + 6}, to_tsvector('english', $${n + 4} || ' ' || $${n + 5} || ' ' || $${n + 6}), $${n + 7}::vector, $${n + 8})`;
    });
    await query(
      `INSERT INTO chunks (id, path, section, title, heading, text, words, embedding, embedding_model)
       VALUES ${rows.join(", ")}
       ON CONFLICT (id) DO UPDATE SET
         path = excluded.path, section = excluded.section, title = excluded.title,
         heading = excluded.heading, text = excluded.text, words = excluded.words,
         embedding = excluded.embedding, embedding_model = excluded.embedding_model`,
      params,
    );
  }
  await query("DELETE FROM chunks WHERE NOT (id = ANY($1::text[]))", [
    chunks.map((c) => c.id),
  ]);
  return {
    documents: docs.length,
    chunks: chunks.length,
    model: embedder?.model,
  };
}

// Builds the index on the first search that finds the table empty. One
// build at a time in this process: searches that arrive meanwhile wait.
let building: Promise<void> | undefined;
async function ensureIndexed(embedder?: Embedder): Promise<void> {
  building ??= (async () => {
    const [row] = await query("SELECT count(*)::int AS n FROM chunks");
    if (Number(row?.n) === 0) await indexKnowledge(embedder);
  })().finally(() => {
    building = undefined;
  });
  return building;
}

// ── find ─────────────────────────────────────────────────────────────────

export type Hit = Chunk & {
  // 0 to 1, higher is closer: 1 minus the cosine distance by meaning, or the
  // share of the question's words the chunk holds by words.
  score: number;
};

export type FindResult = {
  // How the hits were ranked.
  mode: "meaning" | "words";
  hits: Hit[];
};

export const FIND_LIMIT = 10;

const HitRow = z.object({
  id: z.string(),
  path: z.string(),
  section: z.enum(SECTIONS),
  title: z.string(),
  heading: z.string(),
  text: z.string(),
  score: z.coerce.number(),
});

// Words too common to say anything about what a question is about.
const STOPWORDS = new Set(
  "a an and are can could do does for from have how i in is it its me my of on or our should that the their this to was we what when where which who why will with without you your".split(
    " ",
  ),
);

// A question's search words: lowercase, at least 3 letters (or any number,
// such as "60"), no stopwords. Postgres stems them, so "refunds" finds
// "refund". Only [a-z0-9], so each is safe inside a tsquery.
export function queryWords(question: string): string[] {
  const words = question
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => (/^\d+$/.test(w) || w.length >= 3) && !STOPWORDS.has(w));
  return [...new Set(words)];
}

const round = (n: number) => Math.round(n * 1000) / 1000;

// The question's vector, or undefined when the embedder fails (a limit, a
// network error): the search then runs by words instead of failing.
async function embedQuestion(
  embedder: Embedder,
  question: string,
): Promise<number[] | undefined> {
  try {
    const [vector] = await embedder.embed([question], "query");
    return vector;
  } catch (error) {
    console.error("Embedding the question failed; searching by words:", error);
    return undefined;
  }
}

// The chunks closest to a question, best first, from the given sections
// only. By meaning when an embedder is given and the index was built with
// the same model; by words otherwise, including over an index built without
// embeddings and when the embedder fails.
export async function find(
  question: string,
  embedder: Embedder | undefined,
  sections: readonly Section[] = SECTIONS,
  limit = FIND_LIMIT,
): Promise<FindResult> {
  await ensureIndexed(embedder);
  const allowed = SECTIONS.filter((s) => sections.includes(s));

  if (embedder) {
    const [row] = await query(
      "SELECT EXISTS (SELECT 1 FROM chunks WHERE embedding_model = $1) AS ok",
      [embedder.model],
    );
    const vector =
      row?.ok === true ? await embedQuestion(embedder, question) : undefined;
    if (vector) {
      const rows = await query(
        `SELECT id, path, section, title, heading, text,
                1 - (embedding <=> $1::vector) AS score
           FROM chunks
          WHERE embedding_model = $2 AND section = ANY($3::text[])
          ORDER BY embedding <=> $1::vector, id
          LIMIT $4`,
        [vectorLiteral(vector), embedder.model, allowed, limit],
      );
      const hits = rows.map((r) => HitRow.parse(r));
      return {
        mode: "meaning",
        hits: hits.map((h) => ({ ...h, score: round(h.score) })),
      };
    }
  }

  const words = queryWords(question);
  if (words.length === 0) return { mode: "words", hits: [] };
  // Any of the words matches; more matching words rank higher, then
  // Postgres's own rank, then the id so the order is stable.
  const rows = await query(
    `SELECT id, path, section, title, heading, text,
            (SELECT count(*) FROM unnest($1::text[]) AS w
              WHERE words @@ to_tsquery('english', w))::float / $2 AS score
       FROM chunks
      WHERE section = ANY($3::text[]) AND words @@ to_tsquery('english', $4)
      ORDER BY score DESC, ts_rank(words, to_tsquery('english', $4)) DESC, id
      LIMIT $5`,
    [words, words.length, allowed, words.join(" | "), limit],
  );
  const hits = rows.map((r) => HitRow.parse(r));
  return {
    mode: "words",
    hits: hits.map((h) => ({ ...h, score: round(h.score) })),
  };
}

// ── grep ─────────────────────────────────────────────────────────────────

export type GrepMatch = {
  path: string;
  // The ## heading the line sits under (the title before the first one).
  heading: string;
  // The line's number in the document's body, from 1.
  line: number;
  text: string;
};

export const GREP_LIMIT = 50;
const MAX_PATTERN = 200;
// Lines longer than this are searched in their first part only.
const MAX_LINE = 1_000;

// Why a pattern could make the regex engine backtrack for a very long time
// (ReDoS), or undefined when it can't. The pattern comes from a model, in the
// public web chat too, and JavaScript's engine has no time limit, so grep
// refuses what can blow up: a quantified group that holds a quantifier or an
// alternative ("(a+)+", "(a|aa)*"), backreferences and lookarounds. Plain
// text, character classes, anchors and single quantifiers stay allowed.
export function unsafePattern(pattern: string): string | undefined {
  if (/\\[1-9]|\\k</.test(pattern)) return "backreferences are not allowed";
  if (/\(\?<?[=!]/.test(pattern)) return "lookarounds are not allowed";
  // For each open group: does it hold a quantifier or a "|"?
  const groups: boolean[] = [];
  let lastGroupRisky = false;
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === "\\") {
      i++;
      lastGroupRisky = false;
      continue;
    }
    if (c === "[") {
      // Skip the class: quantifiers inside it are plain characters.
      i++;
      if (pattern[i] === "^") i++;
      if (pattern[i] === "]") i++;
      while (i < pattern.length && pattern[i] !== "]") {
        if (pattern[i] === "\\") i++;
        i++;
      }
      lastGroupRisky = false;
      continue;
    }
    if (c === "(") {
      // "(?:" and "(?<name>" open a group too; their "?" isn't a repeat.
      if (pattern[i + 1] === "?") {
        const end = pattern.slice(i).search(/[:>]/);
        if (end > 0) i += end;
      }
      groups.push(false);
      lastGroupRisky = false;
      continue;
    }
    if (c === ")") {
      const risky = groups.pop() ?? false;
      // The group's risk passes to the group around it.
      if (risky && groups.length > 0) groups[groups.length - 1] = true;
      lastGroupRisky = risky;
      continue;
    }
    const quantifier = c === "*" || c === "+" || c === "?" || c === "{";
    if (quantifier && lastGroupRisky) {
      return "a repeated group can't hold another repeat or a |";
    }
    if ((quantifier || c === "|") && groups.length > 0) {
      groups[groups.length - 1] = true;
    }
    lastGroupRisky = false;
  }
  return undefined;
}

// Lines of the raw text that match a regular expression (case ignored), in
// one document or in every document of the given sections. A path outside
// those sections matches nothing. Throws on a pattern that isn't valid or
// could backtrack for too long (unsafePattern).
export async function grep(
  pattern: string,
  docPath?: string,
  sections: readonly Section[] = SECTIONS,
  limit = GREP_LIMIT,
): Promise<GrepMatch[]> {
  if (pattern.length > MAX_PATTERN) {
    throw new Error(`The pattern is longer than ${MAX_PATTERN} characters.`);
  }
  let regex: RegExp;
  try {
    regex = new RegExp(pattern, "i");
  } catch {
    throw new Error(`"${pattern}" is not a valid regular expression.`);
  }
  const unsafe = unsafePattern(pattern);
  if (unsafe) {
    throw new Error(
      `"${pattern}" could take too long to run: ${unsafe}. Search for plain words or a simpler pattern.`,
    );
  }

  let paths: string[];
  if (docPath !== undefined) {
    const where = parsePath(docPath);
    paths = where && sections.includes(where.section) ? [docPath] : [];
  } else {
    paths = (await listDocuments(sections)).map((d) => d.path);
  }

  const matches: GrepMatch[] = [];
  for (const p of paths) {
    const doc = await getDocument(p);
    if (!doc) continue;
    let heading = doc.title;
    const lines = doc.body.split("\n");
    for (const [i, text] of lines.entries()) {
      const h = /^## (.+)$/.exec(text);
      if (h) heading = h[1].trim();
      if (regex.test(text.slice(0, MAX_LINE))) {
        matches.push({ path: p, heading, line: i + 1, text: text.trim() });
        if (matches.length >= limit) return matches;
      }
    }
  }
  return matches;
}
