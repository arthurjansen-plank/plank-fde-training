import { InngestTestEngine } from "@inngest/test";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ io: async () => {} }));

import { watch } from "@/inngest/watch";
import { query } from "@/lib/db";
import { listNotifications } from "@/lib/notify";

// One row per call: `failed` of `calls` failed, each costing `dollars`.
async function seed(
  calls: number,
  failed: number,
  dollars: number,
  minutesAgo = 5,
) {
  const at = new Date(Date.now() - minutesAgo * 60_000).toISOString();
  for (let i = 0; i < calls; i++) {
    await query(
      `INSERT INTO traces
         (at, tenant, name, model, input, output, cached, dollars, ok)
       VALUES ($1, 'visitor-1', 'chat', 'claude-haiku-5-5', 1, 1, 0, $2, $3)`,
      [at, dollars, i >= failed],
    );
  }
}

const run = async () =>
  (
    await new InngestTestEngine({ function: watch }).execute({
      events: [{ name: "watch/requested", data: {} }],
    })
  ).result;
const alerts = async () =>
  (await listNotifications()).map(({ recipient, message, link }) => ({
    recipient,
    message,
    link,
  }));

beforeEach(async () => {
  await query("DELETE FROM traces");
  await query("DELETE FROM notifications");
});

describe("the hourly watch", () => {
  it("runs every hour and on request", () => {
    expect(watch.opts.triggers).toMatchObject([
      { cron: "0 * * * *" },
      { event: "watch/requested" },
    ]);
  });

  it("sends 2 alerts for 11 calls: 2 failed, and they cost over the limit", async () => {
    await seed(11, 2, 0.5);
    expect(await run()).toMatchObject({ failing: true, spending: true });
    const sent = await alerts();
    expect(sent).toHaveLength(2);
    expect(sent).toEqual(
      expect.arrayContaining([
        {
          recipient: "ops",
          message: "2 of 11 model calls failed in the last hour (18%).",
          link: "/admin/traces",
        },
        {
          recipient: "ops",
          message:
            "Model calls cost $5.50 in the last 24 hours, over the limit of $5.00.",
          link: "/admin/traces",
        },
      ]),
    );
  });

  it.each([
    ["no calls", 0, 0],
    ["1 failure in 9 calls: too few to tell", 9, 1],
    ["exactly 10% failed", 10, 1],
    ["all calls fine", 30, 0],
  ])("is quiet with %s", async (_, calls, failed) => {
    await seed(calls, failed, 0.001);
    expect(await run()).toMatchObject({ failing: false, spending: false });
    expect(await alerts()).toEqual([]);
  });

  it("counts failures of the last hour, and spend of the last 24", async () => {
    await seed(11, 11, 0.5, 90);
    expect(await run()).toMatchObject({ failing: false, spending: true });
    await query("DELETE FROM traces");
    await seed(11, 11, 0.5, 25 * 60);
    expect(await run()).toMatchObject({ failing: false, spending: false });
  });

  it("repeats a failure alert each run, and the spend alert once a day", async () => {
    await seed(11, 2, 0.5);
    await run();
    await run();
    const messages = (await alerts()).map(({ message }) => message);
    expect(messages.filter((m) => m.includes("failed"))).toHaveLength(2);
    expect(messages.filter((m) => m.includes("cost"))).toHaveLength(1);
  });
});
