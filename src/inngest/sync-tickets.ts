import { cron } from "inngest";

import { inngest } from "@/inngest/client";
import {
  ticketsReconcileRequested,
  ticketsSyncRequested,
} from "@/inngest/events";
import { upsertContacts } from "@/lib/contacts";
import { documentRecords } from "@/lib/documents";
import { githubConnect, githubEnabled, githubRepo } from "@/lib/github";
import { withMcp } from "@/lib/mcp";
import { listRequests } from "@/lib/requests";
import {
  listTickets,
  pullTickets,
  reconcileTickets,
  upsertTickets,
} from "@/lib/tickets";
import { fromDocument, fromLogin, fromRequest } from "@/lib/unified";

const NIGHTLY = "0 3 * * *";
// Every 15 minutes, except 3:00, when the reconciliation runs instead.
const PULLS = "*/15 0-2,4-23 * * *";
const PULLS_AT_3 = "15,30,45 3 * * *";
// One statement takes only so many params.
const BATCH = 100;

// Copies WorkBot's own requests into the tickets table, a batch at a time.
async function mapRequests(): Promise<number> {
  const tickets = (await listRequests()).map(fromRequest);
  for (let i = 0; i < tickets.length; i += BATCH) {
    await upsertTickets(tickets.slice(i, i + BATCH));
  }
  return tickets.length;
}

// The repository whose tickets the copy holds; none when GITHUB_REPO is unset.
function repoName(): string | undefined {
  try {
    const { owner, repo } = githubRepo();
    return `${owner}/${repo}`;
  } catch {
    return undefined;
  }
}

// Fills the contacts from the stored documents' senders and the tickets'
// assignees, and returns how many people there were.
async function mapContacts(): Promise<number> {
  const source = repoName();
  const [records, tickets] = await Promise.all([
    documentRecords(),
    source ? listTickets(source) : [],
  ]);
  const contacts = [
    // Oldest first: upsertContacts lets a later copy override an earlier one.
    ...records
      .reverse()
      .map(({ kind, data }) => fromDocument(kind, data, "workbot")),
    ...tickets.map(({ source, assignee }) =>
      assignee ? fromLogin(source, assignee) : null,
    ),
  ].filter((contact) => contact !== null);
  await upsertContacts(contacts);
  return new Set(contacts.map((contact) => contact.id)).size;
}

// Every 15 minutes, or now on tickets/sync-requested, maps WorkBot's requests
// into the tickets table and the people in the data into contacts, then pulls
// the repository's issues. At 3:00 UTC, or on tickets/reconcile-requested, it
// reconciles instead of pulling: it reads every issue and fixes what the pulls
// missed. Without a ticketing system only the mapping runs. A failed run (an
// expired token, GitHub down) is retried by Inngest; searches keep reading the
// last copy. One run at a time: a slow pull and the next one would fetch the
// same changes.
export const syncTickets = inngest.createFunction(
  {
    id: "sync-tickets",
    retries: 3,
    concurrency: { limit: 1 },
    triggers: [
      cron(PULLS),
      cron(PULLS_AT_3),
      cron(NIGHTLY),
      ticketsSyncRequested,
      ticketsReconcileRequested,
    ],
  },
  async ({ event, step }) => {
    const mapped = {
      requests: await step.run("requests", mapRequests),
      contacts: await step.run("contacts", mapContacts),
    };
    if (!githubEnabled()) return mapped;
    // A cron's event (inngest/scheduled.timer) carries the schedule that fired.
    const nightly =
      event.name === ticketsReconcileRequested.name ||
      (event.data as { cron?: string } | undefined)?.cron === NIGHTLY;
    if (nightly) {
      const fixed = await step.run("reconcile", () =>
        withMcp(githubConnect, (mcp) => reconcileTickets(mcp, githubRepo())),
      );
      return { ...mapped, ...fixed };
    }
    const pulled = await step.run("pull", () =>
      withMcp(githubConnect, (mcp) => pullTickets(mcp, githubRepo())),
    );
    return { ...mapped, pulled };
  },
);
