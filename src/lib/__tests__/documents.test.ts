import { beforeEach, describe, expect, it, vi } from "vitest";

// The database, with a switch that makes saving a document fail.
const failDocuments = vi.hoisted(() => ({ on: false }));
vi.mock("@/lib/db", async (importOriginal) => {
  const db = await importOriginal<typeof import("@/lib/db")>();
  return {
    ...db,
    query: (text: string, params?: unknown[]) =>
      failDocuments.on && text.includes("INSERT INTO documents")
        ? Promise.reject(new Error('relation "documents" does not exist'))
        : db.query(text, params),
  };
});

import {
  documentRecords,
  fileSource,
  ingest,
  isTimeout,
  listDocuments,
  MAX_FILE_BYTES,
  saveDocument,
  sniff,
  teamFor,
  toRequest,
} from "@/lib/documents";
import { ExtractionError } from "@/lib/extract";
import { clearRequests, createRequest, listRequests } from "@/lib/requests";
import { ACME_INVOICE, DAMAGED_DELIVERY, scripted } from "@/test/documents";
import { mockAgentModel } from "@/test/mock-model";
import { Customer, customer } from "@/lib/customer";

describe("teamFor", () => {
  it("files by another customer's rules, intents and default team", () => {
    const other = Customer.parse({
      ...customer,
      teams: [
        { id: "billing", name: "Billing", asks: "bills", files: "bills" },
        { id: "desk", name: "Desk", asks: "the rest", files: "the rest" },
      ],
      filing: [
        { kind: "invoice", team: "billing" },
        { kind: "email", intents: ["request"], team: "billing" },
      ],
      defaultTeam: "desk",
    });
    expect(teamFor({ kind: "invoice", data: ACME_INVOICE }, other)).toBe(
      "billing",
    );
    expect(teamFor({ kind: "email", data: DAMAGED_DELIVERY }, other)).toBe(
      "desk",
    );
    expect(
      teamFor(
        { kind: "email", data: { ...DAMAGED_DELIVERY, intent: "request" } },
        other,
      ),
    ).toBe("billing");
  });
});

describe("toRequest", () => {
  it("sends an invoice to finance, titled with the vendor, number and total", () => {
    expect(toRequest({ kind: "invoice", data: ACME_INVOICE })).toMatchObject({
      title: "Pay Acme Supplies Co. invoice INV-4471, USD 1,551.35",
      team: "finance",
      priority: "medium",
    });
    const paid = {
      ...ACME_INVOICE,
      dates: { ...ACME_INVOICE.dates, paid: "2026-12-09" },
    };
    expect(toRequest({ kind: "invoice", data: paid }).title).toBe(
      "Record paid Acme Supplies Co. invoice INV-4471, USD 1,551.35",
    );
  });

  it("sends a complaint or a question to support, at the email's urgency", () => {
    expect(toRequest({ kind: "email", data: DAMAGED_DELIVERY })).toMatchObject({
      title: "Order 88213 arrived damaged",
      team: "support",
      priority: "high",
    });
    const fyi = {
      ...DAMAGED_DELIVERY,
      intent: "information" as const,
      urgency: "low" as const,
    };
    expect(toRequest({ kind: "email", data: fyi })).toMatchObject({
      team: "operations",
      priority: "low",
    });
  });

  it("sends a letter to operations, titled with what it asks", () => {
    const request = toRequest({
      kind: "letter",
      data: {
        from: "Kingsbridge Property Management",
        to: "WorkBot Inc.",
        date: "2026-11-27",
        subject: "Renewal of lease no. KPM-3307",
        summary:
          "The lease ends on 28 February 2027; renewal offered at $9,850 a month.",
        fields: [],
        requested: "Confirm in writing by January 15, 2027 whether to renew",
      },
    });
    expect(request).toMatchObject({
      title: "Confirm in writing by January 15, 2027 whether to renew",
      team: "operations",
    });
    // Under the limit, the details are kept whole.
    expect(request.details).toBe(
      "From Kingsbridge Property Management, 2026-11-27.\n" +
        "The lease ends on 28 February 2027; renewal offered at $9,850 a month.",
    );
  });

  it("keeps the title within the request's 120 characters", () => {
    const long = { ...DAMAGED_DELIVERY, subject: "x".repeat(300) };
    expect(toRequest({ kind: "email", data: long }).title).toHaveLength(120);
    // Under the request's 3 characters, the kind stands in.
    const short = { ...DAMAGED_DELIVERY, subject: "Hi" };
    expect(toRequest({ kind: "email", data: short }).title).toBe(
      "Email from a document",
    );
  });

  it("never cuts an emoji in half", () => {
    const { title } = toRequest({
      kind: "letter",
      data: {
        from: "Kingsbridge Property Management",
        to: "WorkBot Inc.",
        date: "2026-11-27",
        subject: "Renewal",
        summary: "Renewal offered.",
        fields: [],
        requested: "a".repeat(118) + "😀😀",
      },
    });
    expect(title).not.toMatch(/[\uD800-\uDBFF]…$/);
    expect(title.endsWith("a…")).toBe(true);
  });
});

describe("ingest", () => {
  beforeEach(clearRequests);

  it("classifies, extracts and files the request, keeping the record on it", async () => {
    const model = mockAgentModel(
      ...scripted("invoice", ACME_INVOICE, { tax: 0.62 }),
    );
    const { request, document } = await ingest(
      { kind: "text", text: "INVOICE INV-4471 …" },
      "invoice-1.pdf",
      model,
    );
    expect(model.doGenerateCalls).toHaveLength(2);
    expect(request).toMatchObject({
      title: "Pay Acme Supplies Co. invoice INV-4471, USD 1,551.35",
      team: "finance",
    });
    expect(document).toMatchObject({
      requestId: request.id,
      kind: "invoice",
      name: "invoice-1.pdf",
      review: ["tax"],
    });
    expect(document.data).toEqual(ACME_INVOICE);
    expect(await listDocuments(request.id)).toEqual([document]);
  });

  it("files nothing when the record never fits", async () => {
    const miss = {
      say: JSON.stringify({ data: { total: "lots" }, confidence: [] }),
    };
    const model = mockAgentModel(
      { say: JSON.stringify({ kind: "invoice" }) },
      miss,
      miss,
      miss,
    );
    await expect(
      ingest({ kind: "text", text: "an invoice" }, "x.pdf", model),
    ).rejects.toBeInstanceOf(ExtractionError);
    expect(await listRequests()).toEqual([]);
  });
});

describe("ingest when the record can't be kept", () => {
  beforeEach(clearRequests);

  it("takes the request back, so no request is left without its record", async () => {
    failDocuments.on = true;
    try {
      const model = mockAgentModel(...scripted("invoice", ACME_INVOICE));
      await expect(
        ingest({ kind: "text", text: "INVOICE INV-4471" }, "a.pdf", model),
      ).rejects.toThrow(/documents/);
      expect(await listRequests()).toEqual([]);
    } finally {
      failDocuments.on = false;
    }
  });
});

describe("the documents table", () => {
  beforeEach(clearRequests);

  it("lists a request's documents newest first, and drops them with it", async () => {
    const request = await createRequest({ title: "Pay Acme", team: "finance" });
    const record = {
      kind: "invoice" as const,
      data: {},
      confidence: {},
      review: [],
    };
    const first = await saveDocument(request.id, { ...record, name: "a.pdf" });
    const second = await saveDocument(request.id, { ...record, name: "b.pdf" });
    expect((await listDocuments(request.id)).map((d) => d.id)).toEqual([
      second.id,
      first.id,
    ]);
    expect(await listDocuments("not-a-uuid")).toEqual([]);
    await clearRequests();
    expect(await listDocuments(request.id)).toEqual([]);
  });

  it("documentRecords lists each stored record with its kind", async () => {
    const request = await createRequest({ title: "Pay Acme", team: "finance" });
    const invoice = { kind: "invoice" as const, data: { vendor: "Acme" } };
    const mail = { kind: "email" as const, data: { from: "d@example.com" } };
    for (const record of [invoice, mail]) {
      await saveDocument(request.id, {
        ...record,
        name: "a.pdf",
        confidence: {},
        review: [],
      });
    }
    const newest = { ...mail, request_id: request.id };
    const oldest = { ...invoice, request_id: request.id };
    expect(await documentRecords()).toEqual([newest, oldest]);
    expect(await documentRecords(1)).toEqual([newest]);
  });
});

const PDF = new TextEncoder().encode("%PDF-1.7\n…");
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);
const WEBP = new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ");

describe("sniff", () => {
  it("knows each format by its first bytes", () => {
    expect(sniff(PDF)).toBe("application/pdf");
    expect(sniff(PNG)).toBe("image/png");
    expect(sniff(JPEG)).toBe("image/jpeg");
    expect(sniff(WEBP)).toBe("image/webp");
    expect(sniff(new TextEncoder().encode("MZ\x90\0"))).toBeUndefined();
    expect(sniff(new Uint8Array())).toBeUndefined();
  });
});

describe("fileSource", () => {
  const file = (bytes: BlobPart, name: string, type: string) =>
    new File([bytes], name, { type });

  it("takes a PDF or an image by its bytes, whatever its name or type say", async () => {
    expect(
      await fileSource(file(PDF, "a.pdf", "application/pdf")),
    ).toMatchObject({
      source: { kind: "file", mediaType: "application/pdf" },
    });
    expect(await fileSource(file(JPEG, "scan", ""))).toMatchObject({
      source: { mediaType: "image/jpeg" },
    });
    // A PNG sent as a PDF is read as the PNG it is.
    expect(
      await fileSource(file(PNG, "a.pdf", "application/pdf")),
    ).toMatchObject({
      source: { mediaType: "image/png" },
    });
  });

  it("refuses an empty, an oversized, or a renamed file", async () => {
    expect(
      await fileSource(file(new Uint8Array(), "a.pdf", "application/pdf")),
    ).toEqual({
      error: "The file is empty.",
    });
    expect(
      await fileSource(
        file(new Uint8Array(MAX_FILE_BYTES + 1), "a.pdf", "application/pdf"),
      ),
    ).toHaveProperty("error");
    // A program renamed .pdf, with a PDF's type, doesn't reach the model.
    expect(
      await fileSource(file("MZ\x90\0 a program", "a.pdf", "application/pdf")),
    ).toEqual({
      error: "Send a PDF, PNG, JPEG or WebP file.",
    });
  });
});

describe("isTimeout", () => {
  it("finds the deadline's abort, as is or wrapped", () => {
    const timeout = new DOMException(
      "The operation timed out.",
      "TimeoutError",
    );
    expect(isTimeout(timeout)).toBe(true);
    expect(isTimeout(new Error("call failed", { cause: timeout }))).toBe(true);
    expect(isTimeout(new Error("other"))).toBe(false);
  });
});
