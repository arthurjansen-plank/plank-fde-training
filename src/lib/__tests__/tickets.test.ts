import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";

import { query } from "@/lib/db";
import { connectMcp } from "@/lib/mcp";
import {
  findTickets,
  issuePages,
  lagSummary,
  lastSync,
  listTickets,
  logLag,
  pullTickets,
  reconcileTickets,
  ticketAssignees,
  upsertTickets,
} from "@/lib/tickets";

type Issue = {
  number: number;
  title: string;
  body: string | null;
  state: string;
  labels: { name: string }[];
  assignees: { login: string }[];
  updated_at: string;
  html_url?: string;
};

const issue = (number: number, title: string, updated: string): Issue => ({
  number,
  title,
  body: `Body of ${title}`,
  state: "OPEN",
  labels: [{ name: "bug" }],
  assignees: [{ login: "ana" }],
  updated_at: updated,
  html_url: `https://github.com/acme/app/issues/${number}`,
});

let issues: Issue[];
let raw: string | undefined;
let calls: Record<string, unknown>[];
// The call of list_issues that fails, counted from 1.
let failAt: number | undefined;

async function fakeGithub() {
  const server = new McpServer({ name: "github", version: "1.0.0" });
  server.registerTool(
    "list_issues",
    {
      inputSchema: {
        owner: z.string(),
        repo: z.string(),
        perPage: z.number().optional(),
        orderBy: z.string().optional(),
        direction: z.string().optional(),
        after: z.string().optional(),
        since: z.string().optional(),
      },
    },
    async (args) => {
      calls.push(args);
      if (calls.length === failAt) {
        return { content: [{ type: "text" as const, text: "not json" }] };
      }
      if (raw !== undefined) {
        return { content: [{ type: "text" as const, text: raw }] };
      }
      const since = args.since;
      const matching = issues
        .filter((i) => !since || new Date(i.updated_at) >= new Date(since))
        .sort((a, b) => a.updated_at.localeCompare(b.updated_at));
      const start = args.after ? Number(args.after) : 0;
      const page = matching.slice(start, start + 2);
      const end = start + page.length;
      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify({
              issues: page,
              pageInfo: {
                hasNextPage: end < matching.length,
                endCursor: String(end),
              },
            }),
          },
        ],
      };
    },
  );
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  return connectMcp(clientSide);
}

const REPO = { owner: "acme", repo: "app" };

beforeEach(async () => {
  await query("DELETE FROM tickets");
  await query("DELETE FROM syncs");
  await query("DELETE FROM filings");
  await query("DELETE FROM ticket_events");
  calls = [];
  raw = undefined;
  failAt = undefined;
  issues = [
    issue(1, "Printer jams on floor two", "2026-01-01T10:00:00Z"),
    issue(2, "VPN drops every hour", "2026-01-02T10:00:00Z"),
    issue(3, "Badge reader offline", "2026-01-03T10:00:00Z"),
  ];
});

describe("pullTickets", () => {
  it("the first pull gets every issue over 2 pages", async () => {
    const mcp = await fakeGithub();
    expect(await pullTickets(mcp, REPO)).toBe(3);
    expect(await listTickets("acme/app")).toHaveLength(3);
    expect(calls).toHaveLength(2);
    expect(calls.every((call) => !("since" in call))).toBe(true);
    await mcp.close();
  });

  it("the next pull sends the latest updated_at and updates a closed issue", async () => {
    const mcp = await fakeGithub();
    await pullTickets(mcp, REPO);
    calls = [];
    issues[0] = {
      ...issues[0],
      state: "CLOSED",
      updated_at: "2026-01-04T10:00:00Z",
    };
    expect(await pullTickets(mcp, REPO)).toBe(2);
    expect(calls[0]?.since).toBe("2026-01-03T10:00:00.000Z");
    const rows = await listTickets("acme/app");
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ number: 1, state: "closed" });
    await mcp.close();
  });

  it("a pull with nothing new records its time", async () => {
    const mcp = await fakeGithub();
    await pullTickets(mcp, REPO);
    const first = await lastSync("acme/app");
    expect(first?.count).toBe(3);
    await new Promise((resolve) => setTimeout(resolve, 5));
    issues = [];
    expect(await pullTickets(mcp, REPO)).toBe(0);
    const second = await lastSync("acme/app");
    expect(second?.count).toBe(0);
    expect(second!.pulledAt.getTime()).toBeGreaterThan(
      first!.pulledAt.getTime(),
    );
    await mcp.close();
  });

  it("builds the link and accepts a null body", async () => {
    const mcp = await fakeGithub();
    issues = [
      {
        ...issue(7, "No link", "2026-01-05T10:00:00Z"),
        body: null,
        html_url: undefined,
      },
    ];
    await pullTickets(mcp, REPO);
    expect(await listTickets("acme/app")).toMatchObject([
      {
        id: "github:acme/app#7",
        body: "",
        link: "https://github.com/acme/app/issues/7",
      },
    ]);
    await mcp.close();
  });
});

describe("issuePages", () => {
  it("asks for 100 oldest-updated issues a page", async () => {
    const mcp = await fakeGithub();
    for await (const page of issuePages(mcp, REPO)) void page;
    expect(calls[0]).toMatchObject({
      perPage: 100,
      orderBy: "UPDATED_AT",
      direction: "ASC",
    });
    await mcp.close();
  });

  it("throws when a page does not parse", async () => {
    const mcp = await fakeGithub();
    raw = JSON.stringify({ issues: [{ number: "x" }] });
    await expect(pullTickets(mcp, REPO)).rejects.toThrow(/unexpected page/);
    raw = "not json";
    await expect(pullTickets(mcp, REPO)).rejects.toThrow(/not JSON/);
    await mcp.close();
  });

  it("stops a server that repeats its cursor", async () => {
    const mcp = await fakeGithub();
    raw = JSON.stringify({
      issues: [],
      pageInfo: { hasNextPage: true, endCursor: "same" },
    });
    await expect(pullTickets(mcp, REPO)).rejects.toThrow(/same cursor/);
    expect(calls).toHaveLength(2);
    await mcp.close();
  });

  it("accepts plain-string names, cuts long titles, keeps only https links", async () => {
    const mcp = await fakeGithub();
    raw = JSON.stringify({
      issues: [
        {
          number: 9,
          title: "x".repeat(900),
          body: null,
          state: "OPEN",
          labels: ["bug", { name: "ui" }],
          assignees: ["ana"],
          updated_at: "2026-01-05T10:00:00Z",
          html_url: "javascript:alert(1)",
        },
      ],
    });
    await pullTickets(mcp, REPO);
    const [row] = await listTickets("acme/app");
    expect(row).toMatchObject({
      labels: ["bug", "ui"],
      assignee: "ana",
      link: "https://github.com/acme/app/issues/9",
    });
    expect(row?.title).toHaveLength(500);
    await mcp.close();
  });
});

describe("listTickets, lastSync and filings", () => {
  it("lists the newest update first and a search holds 10 at most", async () => {
    const mcp = await fakeGithub();
    issues = [
      issue(1, "Old one", "2026-01-20T10:00:00Z"),
      ...Array.from({ length: 12 }, (_, i) =>
        issue(
          i + 2,
          `Printer ${i}`,
          `2026-01-${String(i + 1).padStart(2, "0")}T10:00:00Z`,
        ),
      ),
    ];
    await pullTickets(mcp, REPO);
    expect((await listTickets("acme/app"))[0]?.number).toBe(1);
    expect(await findTickets(["printer"])).toHaveLength(10);
    await mcp.close();
  });

  it("ticketAssignees names each assignee of a source once", async () => {
    const mcp = await fakeGithub();
    issues = [
      issue(1, "One", "2026-01-01T10:00:00Z"),
      issue(2, "Two", "2026-01-02T10:00:00Z"),
      { ...issue(3, "Three", "2026-01-03T10:00:00Z"), assignees: [] },
    ];
    await pullTickets(mcp, REPO);
    expect(await ticketAssignees("acme/app")).toEqual(["ana"]);
    expect(await ticketAssignees("nobody/nothing")).toEqual([]);
    await mcp.close();
  });

  it("lastSync is undefined for an unknown source", async () => {
    expect(await lastSync("nobody/nothing")).toBeUndefined();
  });

  it("filings has a (kind, key) primary key", async () => {
    const insert = (kind: string, key: string) =>
      query(
        "INSERT INTO filings (kind, key, number, link, claimed_at) VALUES ($1, $2, NULL, NULL, now())",
        [kind, key],
      );
    await insert("invoice", "a");
    await insert("email", "a");
    await expect(insert("invoice", "a")).rejects.toThrow();
    await query("DELETE FROM filings");
  });
});

const events = (kind: string) =>
  query(
    "SELECT source, ticket_id, path, lag_ms FROM ticket_events WHERE kind = $1 ORDER BY ticket_id",
    [kind],
  );

describe("lag and reconciliation", () => {
  it("reconcile logs a missed change and a vanished issue", async () => {
    const mcp = await fakeGithub();
    await pullTickets(mcp, REPO);
    issues[0] = {
      ...issues[0],
      state: "CLOSED",
      updated_at: "2026-01-04T10:00:00Z",
    };
    issues.splice(1, 1);
    calls = [];
    const now = new Date("2026-01-04T10:01:00Z");
    expect(await reconcileTickets(mcp, REPO, now)).toEqual({
      missed: 1,
      gone: 1,
    });
    expect(calls.every((call) => !("since" in call))).toBe(true);
    const rows = await listTickets("acme/app");
    expect(rows.map((row) => [row.number, row.state])).toEqual([
      [1, "closed"],
      [3, "open"],
    ]);
    expect(await events("missed")).toEqual([
      {
        source: "acme/app",
        ticket_id: "github:acme/app#1",
        path: "reconcile",
        lag_ms: 60_000,
      },
    ]);
    expect(await events("gone")).toEqual([
      {
        source: "acme/app",
        ticket_id: "github:acme/app#2",
        path: "reconcile",
        lag_ms: null,
      },
    ]);
    expect(await reconcileTickets(mcp, REPO, now)).toEqual({
      missed: 0,
      gone: 0,
    });
    await mcp.close();
  });

  it("reconcile adds a missing issue and leaves other sources alone", async () => {
    const mcp = await fakeGithub();
    await pullTickets(mcp, REPO);
    const [first] = await listTickets("acme/app");
    await upsertTickets([
      { ...first!, id: "github:other/repo#1", source: "other/repo" },
    ]);
    await query("DELETE FROM tickets WHERE id = $1", ["github:acme/app#2"]);
    expect(await reconcileTickets(mcp, REPO)).toEqual({ missed: 1, gone: 0 });
    expect(await listTickets("acme/app")).toHaveLength(3);
    expect(await listTickets("other/repo")).toHaveLength(1);
    await mcp.close();
  });

  it("reconcile deletes nothing when a page fails", async () => {
    const mcp = await fakeGithub();
    await pullTickets(mcp, REPO);
    raw = "not json";
    await expect(reconcileTickets(mcp, REPO)).rejects.toThrow(/not JSON/);
    expect(await listTickets("acme/app")).toHaveLength(3);
    await mcp.close();
  });

  it("the backfill is not a lag", async () => {
    const mcp = await fakeGithub();
    await pullTickets(mcp, REPO);
    expect(await events("lag")).toEqual([]);
    // Nothing changed: the newest issue is read again, but it did not arrive.
    await pullTickets(mcp, REPO);
    expect(await events("lag")).toEqual([]);
    issues = issues.map((i, n) => ({
      ...i,
      updated_at: `2026-01-0${n + 4}T10:00:00Z`,
    }));
    await pullTickets(mcp, REPO);
    const lags = await events("lag");
    expect(lags.map((row) => [row.ticket_id, row.path])).toEqual([
      ["github:acme/app#1", "pull"],
      ["github:acme/app#2", "pull"],
      ["github:acme/app#3", "pull"],
    ]);
    await mcp.close();
  });

  it("a first pull that failed halfway is still the backfill", async () => {
    const mcp = await fakeGithub();
    failAt = 2;
    await expect(pullTickets(mcp, REPO)).rejects.toThrow(/not JSON/);
    expect(await listTickets("acme/app")).toHaveLength(2);
    expect(await pullTickets(mcp, REPO)).toBe(2);
    expect(await listTickets("acme/app")).toHaveLength(3);
    expect(await events("lag")).toEqual([]);
    await mcp.close();
  });

  it("two pulls at once log each arrival once", async () => {
    const mcp = await fakeGithub();
    await pullTickets(mcp, REPO);
    issues[0] = { ...issues[0], updated_at: "2026-01-04T10:00:00Z" };
    issues.push(issue(4, "Door stuck", "2026-01-05T10:00:00Z"));
    await Promise.all([pullTickets(mcp, REPO), pullTickets(mcp, REPO)]);
    expect((await events("lag")).map((row) => row.ticket_id)).toEqual([
      "github:acme/app#1",
      "github:acme/app#4",
    ]);
    await mcp.close();
  });

  it("lagSummary gives the size, the medians and the counts in a window", async () => {
    const now = new Date("2026-02-01T12:00:00Z");
    expect(await lagSummary(24, now)).toEqual({
      size: 0,
      lag: { webhook: null, pull: null },
      missed: 0,
      gone: 0,
    });
    const mcp = await fakeGithub();
    await pullTickets(mcp, REPO);
    const [ticket] = await listTickets("acme/app");
    const aged = (ms: number) => ({
      ...ticket!,
      updatedAt: new Date(now.getTime() - ms),
    });
    await logLag("webhook", [aged(1000), aged(2000), aged(9000)], now);
    // A clock ahead of ours is no lag, and a very old change still fits.
    await logLag("pull", [aged(-5000), aged(90 * 86_400_000)], now);
    await logLag("pull", [aged(500)], new Date("2026-01-01T00:00:00Z"));
    await logLag("pull", [], now);
    // One change missed long before the window, one inside it.
    issues[0] = { ...issues[0], updated_at: "2026-01-04T10:00:00Z" };
    await reconcileTickets(mcp, REPO, new Date("2026-01-04T11:00:00Z"));
    issues[1] = { ...issues[1], updated_at: "2026-01-05T10:00:00Z" };
    issues.pop();
    await reconcileTickets(mcp, REPO, now);
    expect(await lagSummary(24, now)).toEqual({
      size: 2,
      lag: { webhook: 2000, pull: 2_147_483_647 / 2 },
      missed: 1,
      gone: 1,
    });
    await mcp.close();
  });
});

describe("findTickets", () => {
  it("finds nothing for no words, and can be limited to a source", async () => {
    const mcp = await fakeGithub();
    await pullTickets(mcp, REPO);
    expect(await findTickets([])).toEqual([]);
    expect(await findTickets(["  "])).toEqual([]);
    expect(await findTickets(["vpn"], "acme/app")).toHaveLength(1);
    expect(await findTickets(["vpn"], "other/repo")).toHaveLength(0);
    await mcp.close();
  });

  it("matches every word", async () => {
    const mcp = await fakeGithub();
    await pullTickets(mcp, REPO);
    expect(await findTickets(["vpn", "hour"])).toHaveLength(1);
    expect(await findTickets(["vpn", "printer"])).toHaveLength(0);
    await mcp.close();
  });
});
