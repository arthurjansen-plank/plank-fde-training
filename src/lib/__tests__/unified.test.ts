import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { beforeEach, describe, expect, it } from "vitest";

import { query } from "@/lib/db";
import type { WorkRequest } from "@/lib/request-model";
import { SCHEMA } from "@/lib/schema";
import { listTickets, upsertTickets } from "@/lib/tickets";
import { fromIssue, fromRequest } from "@/lib/unified";

// Issue 7 as list_issues returns it, and as a webhook's `issue` carries it.
const listed = {
  number: 7,
  title: "Printer jams",
  body: "On floor two",
  state: "OPEN",
  labels: ["bug", "printer"],
  assignees: ["ana"],
  updated_at: "2026-01-05T10:00:00Z",
};
const hooked = {
  number: 7,
  title: "Printer jams",
  body: "On floor two",
  state: "open",
  labels: [{ name: "bug" }, { name: "printer" }],
  assignee: { login: "ana" },
  updated_at: "2026-01-05T10:00:00Z",
  html_url: "https://github.com/acme/app/issues/7",
  node_id: "I_abc",
};

const at = (time: string, title: string) =>
  fromIssue("acme/app", {
    ...listed,
    title,
    updated_at: `2026-01-05T${time}:00Z`,
  });

beforeEach(async () => {
  await query("DELETE FROM tickets");
});

describe("fromIssue and fromRequest", () => {
  it("a listed issue and a webhook issue give equal tickets", () => {
    const a = fromIssue("acme/app", listed);
    const b = fromIssue("acme/app", hooked);
    const rest = ({ raw, receivedAt, ...ticket }: typeof a) => {
      void raw;
      void receivedAt;
      return ticket;
    };
    expect(rest(a)).toEqual(rest(b));
    expect(a.id).toBe("github:acme/app#7");
    expect(b.raw).toEqual(hooked);
  });

  it("maps a request with its team", () => {
    const request: WorkRequest = {
      id: "3f0c8a52-7d1e-4a55-9d0b-0a4f4a8f2b11",
      title: "New laptop",
      details: "Mine is broken",
      team: "support",
      priority: "high",
      status: "open",
      createdAt: "2026-01-05T10:00:00.000Z",
    };
    expect(fromRequest(request)).toMatchObject({
      id: `workbot:${request.id}`,
      source: "workbot",
      number: null,
      team: "support",
      raw: request,
    });
  });
});

describe("upsertTickets and the schema", () => {
  it("an older version is dropped", async () => {
    await upsertTickets([at("10:00", "Newer")]);
    await upsertTickets([at("09:00", "Older")]);
    expect(await listTickets("acme/app")).toMatchObject([{ title: "Newer" }]);
  });

  it("the migration runs twice", async () => {
    // A database of its own, holding the table as it was before.
    const db = await PGlite.create("memory://", { extensions: { vector } });
    await db.exec(
      `CREATE TABLE tickets (
         id text PRIMARY KEY, source text NOT NULL, number integer NOT NULL,
         title text NOT NULL, body text NOT NULL DEFAULT '', state text NOT NULL,
         assignee text, labels jsonb NOT NULL DEFAULT '[]'::jsonb,
         link text NOT NULL, updated_at timestamptz NOT NULL
       );
       INSERT INTO tickets (id, source, number, title, state, link, updated_at)
       VALUES ('acme/app#7', 'acme/app', 7, 'Old', 'open', 'https://x.test', now())`,
    );
    await db.exec(SCHEMA);
    await db.exec(SCHEMA);
    const { rows } = await db.query(
      "SELECT id, team, raw, received_at IS NOT NULL AS received FROM tickets",
    );
    expect(rows).toEqual([
      { id: "github:acme/app#7", team: null, raw: {}, received: true },
    ]);
    await db.close();
  });
});
