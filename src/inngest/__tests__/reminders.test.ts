import { InngestTestEngine } from "@inngest/test";
import { beforeEach, describe, expect, it } from "vitest";

import { reminders } from "@/inngest/reminders";
import { query } from "@/lib/db";
import { receive, updateItem } from "@/lib/inbox";
import { listNotifications } from "@/lib/notify";
import { clearRequests, createRequest, updateRequest } from "@/lib/requests";

// Rows made old with SQL: nothing in the app sets a past time.
const hoursAgo = (hours: number) =>
  new Date(Date.now() - hours * 3_600_000 - 1000).toISOString();

async function waiting(name: string, hours: number) {
  const { id } = await receive({
    name,
    data: new TextEncoder().encode("%PDF-1.4 …"),
    uploader: "visitor-1",
  });
  await updateItem(id, { status: "awaiting_review" });
  await query("UPDATE inbox SET updated_at = $2 WHERE id = $1", [
    id,
    hoursAgo(hours),
  ]);
  return id;
}

async function filed(title: string, days: number) {
  const { id } = await createRequest({
    title,
    team: "finance",
    priority: "low",
  });
  await query("UPDATE requests SET created_at = $2 WHERE id = $1", [
    id,
    hoursAgo(days * 24),
  ]);
  return id;
}

const run = () =>
  new InngestTestEngine({ function: reminders }).execute({
    events: [{ name: "reminders/requested", data: {} }],
  });

beforeEach(async () => {
  await clearRequests();
  await query("DELETE FROM inbox");
  await query("DELETE FROM notifications");
});

describe("the morning reminders", () => {
  it("run at 9:00 and on request", () => {
    expect(reminders.opts.triggers).toMatchObject([
      { cron: "0 9 * * *" },
      { event: "reminders/requested" },
    ]);
  });

  it("remind of each review over a day old and each request open over a week", async () => {
    const late = await waiting("lease.pdf", 26);
    await waiting("fresh.pdf", 23);
    const stale = await filed("Renew the lease", 9);
    await filed("Book a venue", 6);
    const done = await filed("Pay the rent", 30);
    await updateRequest(done, { status: "done" });

    const { result, ctx } = await run();

    expect(result).toEqual({ reminded: 1, checkedIn: 1 });
    const steps = ctx.step.run.mock.calls.map(([id]) => id);
    expect(new Set(steps)).toEqual(
      new Set([
        "find-waiting",
        "find-stale",
        `remind-${late}`,
        `check-in-${stale}`,
      ]),
    );
    const sent = await listNotifications();
    expect(sent).toHaveLength(2);
    expect(sent).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          recipient: "reviewers",
          message: "Reminder: lease.pdf has waited 26 hours for a review.",
          link: "/admin/inbox",
        }),
        expect.objectContaining({
          recipient: "finance",
          message: "Still open after 9 days: Renew the lease",
          link: `/requests/${stale}`,
        }),
      ]),
    );
  });

  it("remind again on the next run", async () => {
    await waiting("lease.pdf", 26);
    await run();
    await run();
    expect(await listNotifications()).toHaveLength(2);
  });

  it("send nothing when nothing is late", async () => {
    const { result } = await run();
    expect(result).toEqual({ reminded: 0, checkedIn: 0 });
    expect(await listNotifications()).toEqual([]);
  });
});
