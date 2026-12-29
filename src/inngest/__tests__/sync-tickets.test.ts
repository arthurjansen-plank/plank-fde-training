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
  ticketAssignees: vi.fn(),
  upsertTickets: vi.fn(),
}));
const requests = vi.hoisted(() => ({ listRequests: vi.fn() }));
const documents = vi.hoisted(() => ({ documentRecords: vi.fn() }));
const contacts = vi.hoisted(() => ({ upsertContacts: vi.fn() }));
vi.mock("@/lib/github", () => github);
vi.mock("@/lib/tickets", () => tickets);
vi.mock("@/lib/requests", () => requests);
vi.mock("@/lib/documents", () => documents);
vi.mock("@/lib/contacts", () => contacts);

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

const REQUEST = {
  id: "0b6f6f0e-4a57-4f6e-9d43-6f4f4a0f2b11",
  title: "Order a laptop",
  details: "For the new starter.",
  team: "operations",
  priority: "medium",
  status: "open",
  createdAt: "2026-12-01T10:00:00.000Z",
};
const NONE = { requests: 0, contacts: 0 };

const email = (from: string) => ({
  kind: "email",
  data: { from },
  request_id: REQUEST.id,
});

beforeEach(() => {
  vi.clearAllMocks();
  github.githubRepo.mockReturnValue({ owner: "acme", repo: "app" });
  requests.listRequests.mockResolvedValue([]);
  documents.documentRecords.mockResolvedValue([]);
  tickets.ticketAssignees.mockResolvedValue([]);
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

  it("maps the requests and the contacts, even without a ticketing system", async () => {
    github.githubEnabled.mockReturnValue(false);
    requests.listRequests.mockResolvedValue([REQUEST]);
    documents.documentRecords.mockResolvedValue([
      email("Dana Reyes <dana@example.com>"),
    ]);
    tickets.ticketAssignees.mockResolvedValue(["octocat"]);

    for (const event of [REQUESTED, ...NIGHT]) {
      expect(await run(event)).toEqual({ requests: 1, contacts: 2 });
    }

    expect(tickets.upsertTickets).toHaveBeenCalledWith([
      expect.objectContaining({
        id: `workbot:${REQUEST.id}`,
        source: "workbot",
        title: REQUEST.title,
      }),
    ]);
    expect(tickets.ticketAssignees).toHaveBeenCalledWith("acme/app");
    // A document's sender only fills blanks; a login is written as it is.
    expect(contacts.upsertContacts).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          id: "email:dana@example.com",
          source: "workbot",
        }),
      ],
      { keepKnown: true },
    );
    expect(contacts.upsertContacts).toHaveBeenCalledWith([
      expect.objectContaining({ id: "login:acme/app:octocat" }),
    ]);
    expect(github.githubConnect).not.toHaveBeenCalled();
    expect(tickets.pullTickets).not.toHaveBeenCalled();
    expect(tickets.reconcileTickets).not.toHaveBeenCalled();
  });

  it("writes a sender's documents oldest first, keeping what is known", async () => {
    github.githubEnabled.mockReturnValue(false);
    documents.documentRecords.mockResolvedValue([
      email("New Name <dana@example.com>"),
      email("Old Name <dana@example.com>"),
    ]);
    expect(await run()).toEqual({ requests: 0, contacts: 1 });
    const [written, options] = contacts.upsertContacts.mock.calls[0];
    expect(written.map((c: { name: string }) => c.name)).toEqual([
      "Old Name",
      "New Name",
    ]);
    expect(options).toEqual({ keepKnown: true });
  });

  it("maps the contacts without a repository name", async () => {
    github.githubEnabled.mockReturnValue(false);
    github.githubRepo.mockImplementation(() => {
      throw new Error("Set GITHUB_REPO to owner/name.");
    });
    expect(await run()).toEqual(NONE);
    expect(tickets.ticketAssignees).not.toHaveBeenCalled();
  });

  it("pulls on request and every 15 minutes, mapping only on request", async () => {
    const fake = connected();
    tickets.pullTickets.mockResolvedValue(3);
    expect(await run()).toEqual({ ...NONE, pulled: 3 });
    expect(requests.listRequests).toHaveBeenCalledTimes(1);
    for (const schedule of ["*/15 0-2,4-23 * * *", "15,30,45 3 * * *"]) {
      expect(
        await run({
          name: "inngest/scheduled.timer",
          data: { cron: schedule },
        }),
      ).toEqual({ pulled: 3 });
    }
    // The 15-minute pulls map nothing: the same rows 96 times a day.
    expect(requests.listRequests).toHaveBeenCalledTimes(1);
    expect(documents.documentRecords).toHaveBeenCalledTimes(1);
    expect(tickets.pullTickets).toHaveBeenCalledWith(fake, github.githubRepo());
    expect(tickets.reconcileTickets).not.toHaveBeenCalled();
    expect(fake.close).toHaveBeenCalled();
  });

  it("skips a 15-minute pull without a ticketing system", async () => {
    github.githubEnabled.mockReturnValue(false);
    expect(
      await run({
        name: "inngest/scheduled.timer",
        data: { cron: "*/15 0-2,4-23 * * *" },
      }),
    ).toEqual({ skipped: true });
    expect(requests.listRequests).not.toHaveBeenCalled();
  });

  it("reconciles at night and on request", async () => {
    const fake = connected();
    tickets.reconcileTickets.mockResolvedValue({ missed: 1, gone: 2 });
    for (const event of NIGHT) {
      expect(await run(event)).toEqual({ ...NONE, missed: 1, gone: 2 });
    }
    expect(tickets.reconcileTickets).toHaveBeenCalledWith(
      fake,
      github.githubRepo(),
    );
    expect(tickets.pullTickets).not.toHaveBeenCalled();
    expect(fake.close).toHaveBeenCalled();
  });
});
