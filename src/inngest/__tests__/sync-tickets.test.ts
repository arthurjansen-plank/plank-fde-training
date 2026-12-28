import { InngestTestEngine } from "@inngest/test";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Mcp } from "@/lib/mcp";

const github = vi.hoisted(() => ({
  githubEnabled: vi.fn(),
  githubConnect: vi.fn(),
  githubRepo: vi.fn(() => ({ owner: "acme", repo: "app" })),
}));
const tickets = vi.hoisted(() => ({ pullTickets: vi.fn() }));
vi.mock("@/lib/github", () => github);
vi.mock("@/lib/tickets", () => tickets);

import { syncTickets } from "@/inngest/sync-tickets";

const run = async () =>
  (
    await new InngestTestEngine({ function: syncTickets }).execute({
      events: [{ name: "tickets/sync-requested", data: {} }],
    })
  ).result;

beforeEach(() => {
  vi.clearAllMocks();
});

describe("the ticket sync", () => {
  it("runs every 15 minutes and on request", () => {
    expect(syncTickets.opts.triggers).toMatchObject([
      { cron: "*/15 * * * *" },
      { event: "tickets/sync-requested" },
    ]);
  });

  it("retries a failed pull 3 times, one run at a time", () => {
    expect(syncTickets.opts).toMatchObject({
      retries: 3,
      concurrency: { limit: 1 },
    });
  });

  it("skips without a repository", async () => {
    github.githubEnabled.mockReturnValue(false);
    expect(await run()).toEqual({ skipped: true });
    expect(github.githubConnect).not.toHaveBeenCalled();
    expect(tickets.pullTickets).not.toHaveBeenCalled();
  });

  it("pulls with one", async () => {
    const fake = { close: vi.fn(async () => {}) } as unknown as Mcp;
    github.githubEnabled.mockReturnValue(true);
    github.githubConnect.mockResolvedValue(fake);
    tickets.pullTickets.mockResolvedValue(3);
    expect(await run()).toEqual({ pulled: 3 });
    expect(tickets.pullTickets).toHaveBeenCalledWith(fake, github.githubRepo());
    expect(fake.close).toHaveBeenCalled();
  });
});
