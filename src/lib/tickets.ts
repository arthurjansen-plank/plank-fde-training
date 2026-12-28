import { z } from "zod";

import { query } from "@/lib/db";
import type { Mcp } from "@/lib/mcp";

// A copy of a repository's issues in Postgres (`tickets` table), pulled
// through GitHub's MCP server a page at a time, asking only for what changed
// since the last pull. The assistant searches the copy, not GitHub.

// Text from outside people is cut to a size, never rejected: one long issue
// must not stop a pull.
const MAX_TITLE = 500;
const MAX_BODY = 65_536;
const MAX_PAGES = 200;

// A name as a string or as an object with one field, as the REST and GraphQL
// shapes of GitHub differ.
const named = (field: "name" | "login") =>
  z
    .union([z.string(), z.object({ [field]: z.string() })])
    .transform((value) =>
      typeof value === "string"
        ? value
        : (value as Record<string, string>)[field],
    );

const GithubIssue = z.object({
  number: z.number().int(),
  title: z.string().transform((title) => title.slice(0, MAX_TITLE)),
  body: z
    .string()
    .nullish()
    .transform((body) => body?.slice(0, MAX_BODY)),
  state: z.string(),
  labels: z.array(named("name")).nullish(),
  assignees: z.array(named("login")).nullish(),
  assignee: named("login").nullish(),
  updated_at: z.string(),
  // Only an https link is kept; anything else is rebuilt from the number.
  html_url: z
    .string()
    .nullish()
    .transform((url) =>
      url && url.length <= 2048 && url.startsWith("https://") ? url : undefined,
    ),
});
export type GithubIssue = z.infer<typeof GithubIssue>;

const IssuePage = z.object({
  issues: z.array(GithubIssue),
  pageInfo: z
    .object({
      hasNextPage: z.boolean().nullish(),
      endCursor: z.string().nullish(),
    })
    .nullish(),
});

// pg and PGlite give a Date; String() on one would drop its milliseconds.
const toDate = (value: unknown) =>
  value instanceof Date ? value : new Date(String(value));

export type Repo = { owner: string; repo: string };

function parsePage(text: string) {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (error) {
    throw new Error(
      `list_issues returned text that is not JSON: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
  const page = IssuePage.safeParse(json);
  if (!page.success) {
    throw new Error(
      `list_issues returned an unexpected page: ${z.prettifyError(page.error)}`,
    );
  }
  return page.data;
}

// The issues of a repository, one page at a time, oldest update first.
export async function* issuePages(
  mcp: Mcp,
  { owner, repo, since }: Repo & { since?: string },
): AsyncGenerator<GithubIssue[]> {
  let after: string | undefined;
  for (let n = 0; n < MAX_PAGES; n += 1) {
    const text = await mcp.call("list_issues", {
      owner,
      repo,
      perPage: 100,
      orderBy: "UPDATED_AT",
      direction: "ASC",
      ...(after ? { after } : {}),
      ...(since ? { since } : {}),
    });
    const { issues, pageInfo } = parsePage(text);
    yield issues;
    if (!pageInfo?.hasNextPage || !pageInfo.endCursor) return;
    if (pageInfo.endCursor === after) {
      throw new Error("list_issues returned the same cursor twice");
    }
    after = pageInfo.endCursor;
  }
  throw new Error(`list_issues went past ${MAX_PAGES} pages`);
}

export const Ticket = z.object({
  id: z.string(),
  source: z.string(),
  number: z.number().int(),
  title: z.string(),
  body: z.string(),
  state: z.string(),
  assignee: z.string().nullable(),
  labels: z.array(z.string()),
  link: z.string(),
  updatedAt: z.date(),
});
export type Ticket = z.infer<typeof Ticket>;

const COLUMNS =
  "id, source, number, title, body, state, assignee, labels, link, updated_at";

function toTicket(row: Record<string, unknown>): Ticket {
  return Ticket.parse({
    id: row.id,
    source: row.source,
    number: Number(row.number),
    title: row.title,
    body: row.body,
    state: row.state,
    assignee: row.assignee ?? null,
    labels:
      typeof row.labels === "string" ? JSON.parse(row.labels) : row.labels,
    link: row.link,
    updatedAt: toDate(row.updated_at),
  });
}

// The latest update stored for a source, as an ISO time; none before a pull.
async function latestUpdate(source: string): Promise<string | undefined> {
  const rows = await query(
    "SELECT max(updated_at) AS latest FROM tickets WHERE source = $1",
    [source],
  );
  const latest = rows[0]?.latest;
  return latest ? toDate(latest).toISOString() : undefined;
}

// One statement for a whole page; a repeated issue keeps its last copy.
async function savePage({ owner, repo }: Repo, issues: GithubIssue[]) {
  const source = `${owner}/${repo}`;
  const byNumber = new Map(issues.map((issue) => [issue.number, issue]));
  if (byNumber.size === 0) return;
  const params: unknown[] = [];
  const rows = [...byNumber.values()].map((issue) => {
    const assignee = issue.assignees?.[0] ?? issue.assignee;
    params.push(
      `${source}#${issue.number}`,
      source,
      issue.number,
      issue.title,
      issue.body ?? "",
      issue.state.toLowerCase(),
      assignee ?? null,
      JSON.stringify(issue.labels ?? []),
      issue.html_url ??
        `https://github.com/${owner}/${repo}/issues/${issue.number}`,
      new Date(issue.updated_at).toISOString(),
    );
    const n = params.length - 10;
    const ph = (i: number) => `$${n + i}`;
    return `(${[1, 2, 3, 4, 5, 6, 7].map(ph).join(", ")}, ${ph(8)}::jsonb, ${ph(9)}, ${ph(10)})`;
  });
  await query(
    `INSERT INTO tickets (id, source, number, title, body, state, assignee, labels, link, updated_at)
     VALUES ${rows.join(", ")}
     ON CONFLICT (id) DO UPDATE SET
       title = excluded.title,
       body = excluded.body,
       state = excluded.state,
       assignee = excluded.assignee,
       labels = excluded.labels,
       link = excluded.link,
       updated_at = excluded.updated_at`,
    params,
  );
}

// Pulls what changed since the last pull, upserts it, records the pull (even
// when nothing changed) and returns how many issues it got.
export async function pullTickets(mcp: Mcp, repo: Repo): Promise<number> {
  const source = `${repo.owner}/${repo.repo}`;
  const since = await latestUpdate(source);
  let count = 0;
  for await (const page of issuePages(mcp, { ...repo, since })) {
    await savePage(repo, page);
    count += page.length;
  }
  await query(
    `INSERT INTO syncs (source, pulled_at, count) VALUES ($1, $2, $3)
     ON CONFLICT (source) DO UPDATE SET
       pulled_at = excluded.pulled_at,
       count = excluded.count`,
    [source, new Date().toISOString(), count],
  );
  return count;
}

export async function listTickets(source: string): Promise<Ticket[]> {
  const rows = await query(
    `SELECT ${COLUMNS} FROM tickets WHERE source = $1
     ORDER BY updated_at DESC, number DESC`,
    [source],
  );
  return rows.map(toTicket);
}

// Tickets whose title or body holds every word, 10 at most.
export async function findTickets(
  words: string[],
  source?: string,
): Promise<Ticket[]> {
  const terms = words.map((word) => word.trim()).filter(Boolean);
  if (terms.length === 0) return [];
  const escape = (word: string) => word.replace(/[\\%_]/g, "\\$&");
  const where = terms
    .map((_, i) => `(title ILIKE $${i + 1} OR body ILIKE $${i + 1})`)
    .join(" AND ");
  const rows = await query(
    `SELECT ${COLUMNS} FROM tickets
     WHERE ${where}${source ? ` AND source = $${terms.length + 1}` : ""}
     ORDER BY updated_at DESC, number DESC LIMIT 10`,
    [...terms.map((word) => `%${escape(word)}%`), ...(source ? [source] : [])],
  );
  return rows.map(toTicket);
}

const Sync = z.object({ pulledAt: z.date(), count: z.number().int() });

export async function lastSync(
  source: string,
): Promise<z.infer<typeof Sync> | undefined> {
  const rows = await query(
    "SELECT pulled_at, count FROM syncs WHERE source = $1",
    [source],
  );
  const row = rows[0];
  if (!row) return undefined;
  return Sync.parse({
    pulledAt: toDate(row.pulled_at),
    count: Number(row.count),
  });
}
