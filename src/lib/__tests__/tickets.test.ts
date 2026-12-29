import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";

import { query } from "@/lib/db";
import { connectMcp } from "@/lib/mcp";
import {
  findTickets,
  issuePages,
  lastSync,
  listTickets,
  pullTickets,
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
  calls = [];
  raw = undefined;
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
