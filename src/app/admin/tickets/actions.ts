"use server";

import { refresh } from "next/cache";

import { githubConnect, githubEnabled, githubRepo } from "@/lib/github";
import { type Mcp, withMcp } from "@/lib/mcp";
import { rateLimiter } from "@/lib/rate-limit";
import { pullTickets, reconcileTickets, type Repo } from "@/lib/tickets";

// The tickets page's Server Actions. They pull and reconcile as the Inngest
// functions do and return a message the form shows; they never throw. The page
// has no login, so an hour takes at most this many reads of the repository,
// from everyone together (per server instance).
const pulls = rateLimiter({ limit: 12, windowMs: 60 * 60 * 1000 });

// Runs `read` on the repository, within the hourly limit, and refreshes.
async function onRepository(
  failure: string,
  read: (mcp: Mcp, repo: Repo) => Promise<string>,
): Promise<string> {
  if (!githubEnabled()) {
    return "Set GITHUB_TOKEN and GITHUB_REPO (owner/name) to pull tickets.";
  }
  const allowed = pulls.hit("tickets");
  if (!allowed.ok) {
    return `Too many pulls for now. Try again in ${Math.ceil(allowed.retryAfterSeconds / 60)} min.`;
  }
  try {
    const repo = githubRepo();
    const message = await withMcp(githubConnect, (mcp) => read(mcp, repo));
    refresh();
    return message;
  } catch (error) {
    console.error(`Tickets: ${failure}:`, error);
    return `${failure}: ${error instanceof Error ? error.message : String(error)}`;
  }
}

export async function syncNow(_previous: string | undefined): Promise<string> {
  return onRepository("The pull failed", async (mcp, repo) => {
    const count = await pullTickets(mcp, repo);
    return `Pulled ${count} ${count === 1 ? "change" : "changes"}.`;
  });
}

export async function reconcileNow(
  _previous: string | undefined,
): Promise<string> {
  return onRepository("The reconciliation failed", async (mcp, repo) => {
    const { missed, gone } = await reconcileTickets(mcp, repo);
    return `Fixed ${missed} missed and ${gone} gone.`;
  });
}
