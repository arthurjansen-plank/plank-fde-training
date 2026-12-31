import { InngestTestEngine } from "@inngest/test";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ io: async () => {} }));

import { retention } from "@/inngest/retention";
import { query } from "@/lib/db";
import { getItem, receive, updateItem } from "@/lib/inbox";

const daysAgo = (days: number) =>
  new Date(Date.now() - days * 86_400_000).toISOString();

const run = async () =>
  (
    await new InngestTestEngine({ function: retention }).execute({
      events: [{ name: "retention/requested", data: {} }],
    })
  ).result;

async function trace(name: string, days: number) {
  await query(
    `INSERT INTO traces (at, caller, name, model, input, output, cached, ok)
     VALUES ($1, 'visitor-1', $2, 'claude-haiku-5-5', 1, 1, 0, true)`,
    [daysAgo(days), name],
  );
}

async function measurement(ticket: string, days: number) {
  await query(
    `INSERT INTO ticket_events (source, ticket_id, path, kind, lag_ms, at)
     VALUES ('github', $1, 'pull', 'lag', 1, $2)`,
    [ticket, daysAgo(days)],
  );
}

async function session(hash: string, expiresDaysAgo: number) {
  await query(
    `INSERT INTO sessions (hash, key_id, expires_at) VALUES ($1, 'k1', $2)`,
    [hash, daysAgo(expiresDaysAgo)],
  );
}

// An inbox document with a record, whose row last changed `days` ago.
async function document(
  status: "stored" | "rejected" | "expired" | "failed" | "awaiting_review",
  days: number,
) {
  const { id } = await receive({
    name: `${status}.pdf`,
    data: new TextEncoder().encode("%PDF-1.4 a document"),
    uploader: "visitor-1",
  });
  await updateItem(id, { status, kind: "invoice", record: { total: 10 } });
  await query("UPDATE inbox SET updated_at = $2 WHERE id = $1", [
    id,
    daysAgo(days),
  ]);
  return id;
}

const bytesOf = async (id: string) => {
  const [row] = await query(
    "SELECT length(bytes) AS length FROM inbox WHERE id = $1",
    [id],
  );
  return Number(row.length);
};

const column = async (sql: string) =>
  (await query(sql)).map((row) => String(row.value)).sort();

beforeEach(async () => {
  for (const table of [
    "traces",
    "ticket_events",
    "sessions",
    "keys",
    "users",
    "inbox",
  ])
    await query(`DELETE FROM ${table}`);
  await query(
    `INSERT INTO users (id, name, kind, role)
     VALUES ('u1', 'Ada', 'person', 'viewer')`,
  );
  await query(
    `INSERT INTO keys (id, user_id, hash, last4)
     VALUES ('k1', 'u1', 'hash', 'abcd')`,
  );
});

describe("the nightly retention", () => {
  it("runs at 03:30 UTC and on request", () => {
    expect(retention.opts.triggers).toMatchObject([
      { cron: "30 3 * * *" },
      { event: "retention/requested" },
    ]);
  });

  it("deletes what is past its window and keeps the rest", async () => {
    await trace("old", 91);
    await trace("new", 1);
    await session("expired", 1);
    await session("live", -1);
    const id = await document("stored", 31);

    expect(await run()).toEqual({
      traces: 1,
      measurements: 0,
      sessions: 1,
      documents: 1,
    });
    expect(await column("SELECT name AS value FROM traces")).toEqual(["new"]);
    expect(await column("SELECT hash AS value FROM sessions")).toEqual([
      "live",
    ]);
    expect(await bytesOf(id)).toBe(0);
    expect(await getItem(id)).toMatchObject({
      name: "stored.pdf",
      status: "stored",
      kind: "invoice",
      record: { total: 10 },
    });
  });

  it("deletes measurements past their window", async () => {
    await measurement("old", 31);
    await measurement("new", 29);
    expect(await run()).toMatchObject({ measurements: 1 });
    expect(
      await column("SELECT ticket_id AS value FROM ticket_events"),
    ).toEqual(["new"]);
  });

  it("empties only the documents whose run ended long enough ago", async () => {
    const ended = await Promise.all(
      (["rejected", "expired", "failed"] as const).map((status) =>
        document(status, 31),
      ),
    );
    const waiting = await document("awaiting_review", 31);
    const recent = await document("stored", 29);

    expect(await run()).toMatchObject({ documents: 3 });
    for (const id of ended) expect(await bytesOf(id)).toBe(0);
    expect(await bytesOf(waiting)).toBeGreaterThan(0);
    expect(await bytesOf(recent)).toBeGreaterThan(0);
  });

  it("a second run deletes nothing", async () => {
    await trace("old", 91);
    await measurement("old", 31);
    await session("expired", 1);
    await document("stored", 31);
    await run();
    expect(await run()).toEqual({
      traces: 0,
      measurements: 0,
      sessions: 0,
      documents: 0,
    });
  });
});
