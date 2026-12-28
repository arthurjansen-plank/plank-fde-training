"use server";

import { refresh } from "next/cache";

import { githubConnect, githubEnabled, githubRepo } from "@/lib/github";
import { withMcp } from "@/lib/mcp";
import { rateLimiter } from "@/lib/rate-limit";
import { pullTickets } from "@/lib/tickets";

// The tickets page's Server Action. It pulls as the Inngest function does and
// returns a message the form shows; it never throws. The page has no login,
// so an hour takes at most this many pulls, from everyone together (per
// server instance).
const pulls = rateLimiter({ limit: 12, windowMs: 60 * 60 * 1000 });

export async function syncNow(_previous: string | undefined): Promise<string> {
  if (!githubEnabled()) {
    return "Set GITHUB_TOKEN and GITHUB_REPO (owner/name) to pull tickets.";
  }
  const allowed = pulls.hit("tickets");
  if (!allowed.ok) {
    return `Too many pulls for now. Try again in ${Math.ceil(allowed.retryAfterSeconds / 60)} min.`;
  }
  try {
    const repo = githubRepo();
    const count = await withMcp(githubConnect, (mcp) => pullTickets(mcp, repo));
    refresh();
    return `Pulled ${count} ${count === 1 ? "change" : "changes"}.`;
  } catch (error) {
    console.error("Tickets: the pull failed:", error);
    return `The pull failed: ${error instanceof Error ? error.message : String(error)}`;
  }
}
