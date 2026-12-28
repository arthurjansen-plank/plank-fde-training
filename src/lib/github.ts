import { z } from "zod";

import { env } from "@/lib/env";
import { once } from "@/lib/filings";
import { connectMcp, type Mcp, remote, withMcp } from "@/lib/mcp";
import { findTickets } from "@/lib/tickets";
import { type Tool, tool } from "@/lib/tool";

export const GITHUB_MCP_URL = "https://api.githubcopilot.com/mcp/";

function parseRepo(value: string | undefined) {
  const [owner, repo, ...rest] = (value ?? "").split("/");
  return owner && repo && rest.length === 0 ? { owner, repo } : undefined;
}

// True only when a token and an owner/name repository are set.
export function githubEnabled(): boolean {
  return Boolean(env.githubToken) && parseRepo(env.githubRepo) !== undefined;
}

export function githubRepo(): { owner: string; repo: string } {
  const parsed = parseRepo(env.githubRepo);
  if (!parsed) throw new Error("Set GITHUB_REPO to owner/name.");
  return parsed;
}

// Connects to GitHub's MCP server, with the issues toolset only.
export function githubConnect() {
  if (!env.githubToken) throw new Error("Set GITHUB_TOKEN.");
  return connectMcp(
    remote(GITHUB_MCP_URL, env.githubToken, { "X-MCP-Toolsets": "issues" }),
  );
}

// ---- Tools for the chat: find, file and comment on tickets ----

type Repo = { owner: string; repo: string };

const KEY = z.string().min(1).max(100);
const DRY_RUN = z
  .boolean()
  .default(false)
  .describe("True to describe the write without making it.");

const issueLine = (key: string) => `Filed by WorkBot (${key}).`;
const commentLine = (key: string) => `Comment by WorkBot (${key}).`;

function parseJson<T extends z.ZodType>(
  name: string,
  schema: T,
  raw: string,
): z.infer<T> {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new Error(`GitHub's ${name} returned text that is not JSON.`);
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    throw new Error(
      `GitHub's ${name} returned something unexpected: ${z.prettifyError(parsed.error)}`,
    );
  }
  return parsed.data;
}

const Written = z.object({ url: z.string().min(1) });
const Found = z.object({
  items: z.array(
    z.object({
      number: z.number().int(),
      html_url: z.string(),
      body: z.string().nullish(),
    }),
  ),
});
const Comments = z.array(
  z.object({ body: z.string().nullish(), html_url: z.string() }),
);

const hasLine = (body: string | null | undefined, line: string) =>
  (body ?? "").split(/\r?\n/).some((l) => l.trim() === line);

function numberOf(link: string): number {
  const last = link.split("#")[0].split("/").filter(Boolean).at(-1);
  const number = Number(last);
  if (!Number.isInteger(number)) {
    throw new Error(`GitHub returned a link without a number: ${link}`);
  }
  return number;
}

function outcome(what: string, filing: Awaited<ReturnType<typeof once>>) {
  if (filing.status === "in_flight") {
    return `The ${what} with this key is still being written by another call. Don't write it again; check with find_ticket in a minute.`;
  }
  const done = filing.status === "repeat" ? "was already made" : "was made";
  return `The ${what} ${done}: ticket #${filing.number}, ${filing.link}`;
}

// find_ticket, file_ticket and comment_on_ticket. `connect` opens GitHub's
// MCP server for each write; `repo` names the repository.
export function githubTools(
  connect: () => Promise<Mcp> = githubConnect,
  repo: () => Repo = githubRepo,
): Tool[] {
  const findTicket = tool({
    name: "find_ticket",
    description:
      "Searches the synced copy of the team's tickets (GitHub issues) by words and returns up to 10 with number, title, state and link. It changes nothing. Call it first, before file_ticket or comment_on_ticket, to see whether a ticket already covers the matter.",
    input: z.object({
      words: z
        .string()
        .min(1)
        .max(200)
        .describe("A few words every ticket must contain."),
    }),
    async run({ words }) {
      const { owner, repo: name } = repo();
      const found = await findTickets(words.split(/\s+/), `${owner}/${name}`);
      if (found.length === 0) {
        return `No ticket matched "${words}". File one only if the person asks.`;
      }
      return found
        .map((t) => `#${t.number} [${t.state}] ${t.title} ${t.link}`)
        .join("\n");
    },
  });

  const fileTicket = tool({
    name: "file_ticket",
    description:
      "Files a new ticket (a GitHub issue) in the team's repository, once per key: the same key again returns the same ticket. It changes the repository: everyone with access sees the issue. Call find_ticket first, and call this only when the person asks for a ticket, never to answer a question. Put nothing personal in it. It never closes, reassigns or deletes a ticket. Use dry_run to show what would be filed.",
    input: z.object({
      title: z.string().min(1).max(200).describe("A short title."),
      body: z.string().min(1).max(10_000).describe("What and why."),
      key: KEY.describe("An id for this filing, such as the request's id."),
      dry_run: DRY_RUN,
    }),
    async run({ title, body, key, dry_run }) {
      const text = `${body.trimEnd()}\n\n${issueLine(key)}`;
      if (dry_run) {
        return `Dry run, nothing filed. Would file the ticket "${title}" with this body:\n${text}`;
      }
      const { owner, repo: name } = repo();
      const filing = await once(
        "issue",
        key,
        () =>
          withMcp(connect, async (mcp) => {
            const out = parseJson(
              "issue_write",
              Written,
              await mcp.call("issue_write", {
                method: "create",
                owner,
                repo: name,
                title,
                body: text,
              }),
            );
            return { number: numberOf(out.url), link: out.url };
          }),
        () =>
          withMcp(connect, async (mcp) => {
            const out = parseJson(
              "search_issues",
              Found,
              await mcp.call("search_issues", {
                query: `repo:${owner}/${name} is:issue "${issueLine(key)}"`,
              }),
            );
            const hit = out.items.find((i) => hasLine(i.body, issueLine(key)));
            return hit ? { number: hit.number, link: hit.html_url } : undefined;
          }),
      );
      return outcome("ticket", filing);
    },
  });

  const commentOnTicket = tool({
    name: "comment_on_ticket",
    description:
      "Adds a comment to an existing ticket (a GitHub issue), once per key: the same key again returns the same comment. It changes the repository: everyone with access sees the comment. Call find_ticket first to get the number. Put nothing personal in the comment. It never closes, reassigns or deletes a ticket. Use dry_run to show what would be written.",
    input: z.object({
      number: z.number().int().positive().describe("The ticket's number."),
      text: z.string().min(1).max(10_000).describe("The comment."),
      key: KEY.describe("An id for this comment."),
      dry_run: DRY_RUN,
    }),
    async run({ number, text, key, dry_run }) {
      const body = `${text.trimEnd()}\n\n${commentLine(key)}`;
      if (dry_run) {
        return `Dry run, nothing written. Would comment on ticket #${number}:\n${body}`;
      }
      const { owner, repo: name } = repo();
      const filing = await once(
        "comment",
        key,
        () =>
          withMcp(connect, async (mcp) => {
            const out = parseJson(
              "add_issue_comment",
              Written,
              await mcp.call("add_issue_comment", {
                owner,
                repo: name,
                issue_number: number,
                body,
              }),
            );
            return { number, link: out.url };
          }),
        () =>
          withMcp(connect, async (mcp) => {
            const out = parseJson(
              "issue_read",
              Comments,
              await mcp.call("issue_read", {
                method: "get_comments",
                owner,
                repo: name,
                issue_number: number,
              }),
            );
            const hit = out.find((c) => hasLine(c.body, commentLine(key)));
            return hit ? { number, link: hit.html_url } : undefined;
          }),
      );
      return outcome("comment", filing);
    },
  });

  return [findTicket, fileTicket, commentOnTicket] as Tool[];
}
