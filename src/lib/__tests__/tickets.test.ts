import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";

import { query } from "@/lib/db";
import { connectMcp } from "@/lib/mcp";
import { findTickets, lastSync, listTickets, pullTickets } from "@/lib/tickets";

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
  calls = [];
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
        id: "acme/app#7",
        body: "",
        link: "https://github.com/acme/app/issues/7",
      },
    ]);
    await mcp.close();
  });
});

describe("findTickets", () => {
  it("matches every word", async () => {
    const mcp = await fakeGithub();
    await pullTickets(mcp, REPO);
    expect(await findTickets(["vpn", "hour"])).toHaveLength(1);
    expect(await findTickets(["vpn", "printer"])).toHaveLength(0);
    await mcp.close();
  });
});
