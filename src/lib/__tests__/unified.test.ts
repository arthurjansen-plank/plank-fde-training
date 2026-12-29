import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";

import { query } from "@/lib/db";
import { Invoice } from "@/lib/document-model";
import type { WorkRequest } from "@/lib/request-model";
import { SCHEMA } from "@/lib/schema";
import { listTickets, upsertTickets } from "@/lib/tickets";
import {
  Contact,
  fromDocument,
  fromIssue,
  fromLogin,
  fromRequest,
} from "@/lib/unified";
import { ACME_INVOICE, DAMAGED_DELIVERY } from "@/test/documents";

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

  it("routes an issue by its words", () => {
    const titled = (title: string) =>
      fromIssue("acme/app", { ...listed, title });
    expect(titled("Refund for invoice 12")).toMatchObject({
      team: "finance",
      teamRule: "route-finance",
    });
    expect(titled("Hello")).toMatchObject({ team: null, teamRule: null });
    // The body's words count too.
    expect(
      fromIssue("acme/app", { ...hooked, body: "The delivery is late" }),
    ).toMatchObject({ team: "operations", teamRule: "route-operations" });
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

describe("contacts from logins and documents", () => {
  const letter = {
    from: "Joao Lima <Joao@Lima.example>",
    to: null,
    date: null,
    subject: null,
    summary: "A notice.",
    fields: [],
    requested: null,
  };

  it("maps a document of each kind, or none", () => {
    const invoice = fromDocument(
      "invoice",
      {
        ...ACME_INVOICE,
        vendor_email: "Billing@Acme.example",
        vendor_phone: "+1 555 0100",
      },
      "inbox",
    );
    expect(invoice).toMatchObject({
      id: "email:billing@acme.example",
      kind: "person",
      name: "Acme Supplies Co.",
      email: "billing@acme.example",
      phone: "+15550100",
      company: "Acme Supplies Co.",
      source: "inbox",
    });
    expect(Contact.parse(invoice)).toEqual(invoice);
    expect(fromDocument("email", DAMAGED_DELIVERY, "inbox")).toMatchObject({
      id: "email:marta.kowalski@brightpath-dental.example",
      name: null,
      email: "marta.kowalski@brightpath-dental.example",
    });
    expect(fromDocument("letter", letter, "inbox")).toMatchObject({
      id: "email:joao@lima.example",
      name: "Joao Lima",
      email: "joao@lima.example",
    });
    const job = { title: "Driver", company: "Acme" };
    expect(fromDocument("job", job, "inbox")).toBeNull();
  });

  it("cleans a sender's phone and takes a company from their domain", () => {
    const invoiced = (vendor_phone: string) =>
      fromDocument("invoice", { ...ACME_INVOICE, vendor_phone }, "inbox");
    expect(invoiced("(555) 123-4567")?.phone).toBe("+15551234567");
    expect(invoiced("555 123 4567 ext. 2")?.phone).toBe("555 123 4567 ext. 2");
    const from = (address: string) =>
      fromDocument("letter", { ...letter, from: address }, "inbox");
    expect(from("ana@acme.com")?.company).toBe("acme.com");
    expect(from("ana@gmail.com")?.company).toBeNull();
  });

  it("keys a sender without an address by name", () => {
    expect(fromDocument("invoice", ACME_INVOICE, "inbox")).toMatchObject({
      id: "name:acme supplies co.",
      email: null,
    });
    const signed = { ...letter, from: "Ana Silva" };
    expect(fromDocument("letter", signed, "inbox")).toMatchObject({
      id: "name:ana silva",
      name: "Ana Silva",
    });
  });

  it("gives null without a name or an email", () => {
    const unsigned = { ...letter, from: null };
    expect(fromDocument("letter", unsigned, "inbox")).toBeNull();
    const blank = { ...DAMAGED_DELIVERY, from: " " };
    expect(fromDocument("email", blank, "inbox")).toBeNull();
  });

  it("takes only the address from an invoice's email field", () => {
    const emailOf = (vendor_email: string) =>
      fromDocument("invoice", { ...ACME_INVOICE, vendor_email }, "inbox")
        ?.email;
    expect(emailOf("Billing <Billing@Acme.example>")).toBe(
      "billing@acme.example",
    );
    expect(emailOf("ap@acme.example, ar@acme.example")).toBe("ap@acme.example");
    expect(emailOf("Write to ap@acme.example.")).toBe("ap@acme.example");
    expect(emailOf("see our website")).toBeNull();
  });

  it("keeps a sender's text on one line", () => {
    const from = "Ana\nSilva\u0000\r\n- Bo, 555";
    expect(fromDocument("letter", { ...letter, from }, "inbox")).toMatchObject({
      name: "Ana Silva - Bo, 555",
    });
  });

  it("reads an invoice saved without the contact fields", () => {
    const { vendor_email, vendor_phone, ...saved } = ACME_INVOICE;
    expect([vendor_email, vendor_phone]).toEqual([null, null]);
    expect(Invoice.parse(saved)).toEqual(ACME_INVOICE);
    // The model is still asked for both.
    expect(z.toJSONSchema(Invoice).required).toEqual(
      expect.arrayContaining(["vendor_email", "vendor_phone"]),
    );
  });

  it("maps a login with no email", () => {
    expect(fromLogin("acme/app", "ana")).toMatchObject({
      id: "login:acme/app:ana",
      kind: "login",
      name: "ana",
      email: null,
      source: "acme/app",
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
