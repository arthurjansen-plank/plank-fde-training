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
  pullTickets,
  reconcileTickets,
  ticketAssignees,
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
  const [records, assignees] = await Promise.all([
    documentRecords(),
    source ? ticketAssignees(source) : [],
  ]);
  // Anyone can upload a document naming any sender, so a sender's details
  // already known are kept: a document only fills blanks, oldest first.
  const senders = records
    .reverse()
    .map(({ kind, data }) => fromDocument(kind, data, "workbot"))
    .filter((contact) => contact !== null);
  const logins = source
    ? assignees.map((login) => fromLogin(source, login))
    : [];
  await upsertContacts(senders, { keepKnown: true });
  await upsertContacts(logins);
  return new Set([...senders, ...logins].map((contact) => contact.id)).size;
}

// Every 15 minutes it pulls the repository's issues. At 3:00 UTC, or on
// tickets/reconcile-requested, it reconciles instead: it reads every issue and
// fixes what the pulls missed. At 3:00 and on either request it first maps
// WorkBot's requests into the tickets table and the people in the data into
// contacts. Without a ticketing system only the mapping runs. A failed run (an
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
    // A cron's event (inngest/scheduled.timer) carries the schedule that fired.
    const schedule = (event.data as { cron?: string } | undefined)?.cron;
    const nightly =
      event.name === ticketsReconcileRequested.name || schedule === NIGHTLY;
    // The 15-minute pulls only pull: mapping every request and document 96
    // times a day would rewrite the same rows and keep the database awake.
    const mapping = nightly || event.name === ticketsSyncRequested.name;
    const mapped = mapping
      ? {
          requests: await step.run("requests", mapRequests),
          contacts: await step.run("contacts", mapContacts),
        }
      : {};
    if (!githubEnabled()) return mapping ? mapped : { skipped: true };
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
