import { prerender } from "react-dom/static";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { query } from "@/lib/db";

vi.mock("next/server", () => ({ connection: async () => {} }));

const github = vi.hoisted(() => ({
  githubEnabled: vi.fn(),
  githubRepo: vi.fn(),
  githubConnect: vi.fn(),
}));
vi.mock("@/lib/github", () => github);

import TicketsPage from "../page";

// The page's words, without tags or React's text separators.
async function text() {
  const { prelude } = await prerender(<TicketsPage />);
  const markup = await new Response(prelude).text();
  return markup.replace(/<!--.*?-->/g, "").replace(/<[^>]+>/g, "");
}

const event = (path: string, kind: string, lag: number | null) =>
  query(
    `INSERT INTO ticket_events (source, ticket_id, path, kind, lag_ms)
     VALUES ('acme/it', 'acme/it#1', $1, $2, $3)`,
    [path, kind, lag],
  );

beforeEach(async () => {
  await query("DELETE FROM ticket_events");
  github.githubEnabled.mockReturnValue(true);
  github.githubRepo.mockReturnValue({ owner: "acme", repo: "it" });
});

describe("TicketsPage", () => {
  it("shows the medians and what reconciliation fixed", async () => {
    await event("webhook", "lag", 1_000);
    await event("webhook", "lag", 3_000);
    await event("pull", "lag", 4 * 60_000);
    await event("reconcile", "missed", 500);
    await event("reconcile", "gone", null);
    const page = await text();
    expect(page).toContain("2 s webhook");
    expect(page).toContain("4 min by pull");
    expect(page).toContain("1 missed");
    expect(page).toContain("1 gone");
    expect(page).toContain("Reconcile now");
    expect(page).toContain("Page cache");
  });

  it("says none yet without a lag", async () => {
    const page = await text();
    expect(page).toContain("none yet webhook");
    expect(page).toContain("none yet by pull");
  });

  it("shows only the cache card without a repository", async () => {
    github.githubEnabled.mockReturnValue(false);
    const page = await text();
    expect(page).toContain("Page cache");
    expect(page).not.toContain("Median lag");
    expect(page).not.toContain("Reconcile now");
  });
});
