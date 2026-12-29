import { InngestTestEngine } from "@inngest/test";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Mcp } from "@/lib/mcp";

const github = vi.hoisted(() => ({
  githubEnabled: vi.fn(),
  githubConnect: vi.fn(),
  githubRepo: vi.fn(() => ({ owner: "acme", repo: "app" })),
}));
const tickets = vi.hoisted(() => ({
  pullTickets: vi.fn(),
  reconcileTickets: vi.fn(),
}));
vi.mock("@/lib/github", () => github);
vi.mock("@/lib/tickets", () => tickets);

import { syncTickets } from "@/inngest/sync-tickets";

const REQUESTED = { name: "tickets/sync-requested", data: {} };
const NIGHT = [
  { name: "tickets/reconcile-requested", data: {} },
  { name: "inngest/scheduled.timer", data: { cron: "0 3 * * *" } },
];

const run = async (event: { name: string; data: object } = REQUESTED) =>
  (
    await new InngestTestEngine({ function: syncTickets }).execute({
      events: [event],
    })
  ).result;

function connected() {
  const fake = { close: vi.fn(async () => {}) } as unknown as Mcp;
  github.githubEnabled.mockReturnValue(true);
  github.githubConnect.mockResolvedValue(fake);
  return fake;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("the ticket sync", () => {
  it("runs every 15 minutes, at night and on request", () => {
    expect(syncTickets.opts.triggers).toMatchObject([
      { cron: "*/15 0-2,4-23 * * *" },
      { cron: "15,30,45 3 * * *" },
      { cron: "0 3 * * *" },
      { event: "tickets/sync-requested" },
      { event: "tickets/reconcile-requested" },
    ]);
  });

  it("retries a failed pull 3 times, one run at a time", () => {
    expect(syncTickets.opts).toMatchObject({
      retries: 3,
      concurrency: { limit: 1 },
    });
  });

  it("skips without a ticketing system", async () => {
    github.githubEnabled.mockReturnValue(false);
    for (const event of [REQUESTED, ...NIGHT]) {
      expect(await run(event)).toEqual({ skipped: true });
    }
    expect(github.githubConnect).not.toHaveBeenCalled();
    expect(tickets.pullTickets).not.toHaveBeenCalled();
    expect(tickets.reconcileTickets).not.toHaveBeenCalled();
  });

  it("pulls on request and every 15 minutes", async () => {
    const fake = connected();
    tickets.pullTickets.mockResolvedValue(3);
    expect(await run()).toEqual({ pulled: 3 });
    for (const schedule of ["*/15 0-2,4-23 * * *", "15,30,45 3 * * *"]) {
      expect(
        await run({
          name: "inngest/scheduled.timer",
          data: { cron: schedule },
        }),
      ).toEqual({ pulled: 3 });
    }
    expect(tickets.pullTickets).toHaveBeenCalledWith(fake, github.githubRepo());
    expect(tickets.reconcileTickets).not.toHaveBeenCalled();
    expect(fake.close).toHaveBeenCalled();
  });

  it("reconciles at night and on request", async () => {
    const fake = connected();
    tickets.reconcileTickets.mockResolvedValue({ missed: 1, gone: 2 });
    for (const event of NIGHT) {
      expect(await run(event)).toEqual({ missed: 1, gone: 2 });
    }
    expect(tickets.reconcileTickets).toHaveBeenCalledWith(
      fake,
      github.githubRepo(),
    );
    expect(tickets.pullTickets).not.toHaveBeenCalled();
    expect(fake.close).toHaveBeenCalled();
  });
});
