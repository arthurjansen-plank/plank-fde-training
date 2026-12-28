import { z } from "zod";

import { query } from "@/lib/db";
import type { Mcp } from "@/lib/mcp";

// A copy of a repository's issues in Postgres (`tickets` table), pulled
// through GitHub's MCP server a page at a time, asking only for what changed
// since the last pull. The assistant searches the copy, not GitHub.

const nullish = <T extends z.ZodType>(schema: T) =>
  schema.nullish().transform((value) => value ?? undefined);

const GithubIssue = z.object({
  number: z.number().int(),
  title: z.string(),
  body: z.string().nullish(),
  state: z.string(),
  labels: z.array(z.object({ name: z.string() })).nullish(),
  assignees: z.array(z.object({ login: z.string() })).nullish(),
  assignee: z.object({ login: z.string() }).nullish(),
  updated_at: z.string(),
  html_url: nullish(z.string()),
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
  for (;;) {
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
    after = pageInfo.endCursor;
  }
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

async function save({ owner, repo }: Repo, issue: GithubIssue) {
  const source = `${owner}/${repo}`;
  const assignee = issue.assignees?.[0]?.login ?? issue.assignee?.login;
  await query(
    `INSERT INTO tickets (id, source, number, title, body, state, assignee, labels, link, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10)
     ON CONFLICT (id) DO UPDATE SET
       title = excluded.title,
       body = excluded.body,
       state = excluded.state,
       assignee = excluded.assignee,
       labels = excluded.labels,
       link = excluded.link,
       updated_at = excluded.updated_at`,
    [
      `${source}#${issue.number}`,
      source,
      issue.number,
      issue.title,
      issue.body ?? "",
      issue.state.toLowerCase(),
      assignee ?? null,
      JSON.stringify((issue.labels ?? []).map((label) => label.name)),
      issue.html_url ??
        `https://github.com/${owner}/${repo}/issues/${issue.number}`,
      new Date(issue.updated_at).toISOString(),
    ],
  );
}

// Pulls what changed since the last pull, upserts it, records the pull (even
// when nothing changed) and returns how many issues it got.
export async function pullTickets(mcp: Mcp, repo: Repo): Promise<number> {
  const source = `${repo.owner}/${repo.repo}`;
  const since = await latestUpdate(source);
  let count = 0;
  for await (const page of issuePages(mcp, { ...repo, since })) {
    for (const issue of page) {
      await save(repo, issue);
      count += 1;
    }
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
export async function findTickets(words: string[]): Promise<Ticket[]> {
  const terms = words.map((word) => word.trim()).filter(Boolean);
  const escape = (word: string) => word.replace(/[\\%_]/g, "\\$&");
  const where = terms
    .map((_, i) => `(title ILIKE $${i + 1} OR body ILIKE $${i + 1})`)
    .join(" AND ");
  const rows = await query(
    `SELECT ${COLUMNS} FROM tickets ${where ? `WHERE ${where}` : ""}
     ORDER BY updated_at DESC, number DESC LIMIT 10`,
    terms.map((word) => `%${escape(word)}%`),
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
