import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { MockLanguageModelV4 } from "ai/test";
import { afterAll, describe, expect, it, vi } from "vitest";

import { Email, Invoice } from "@/lib/document-model";
import {
  classify,
  CLASSIFY_TOKENS,
  content,
  extract,
  ExtractionError,
  fromPath,
  prepare,
  reasonOf,
} from "@/lib/extract";
import { mockAgentModel } from "@/test/mock-model";

// The engine with a scripted model: each step is one model call's reply.
// No network: a page comes from a fake fetch on a public address.

const json = (value: unknown) => ({ say: JSON.stringify(value) });

const INVOICE = {
  vendor: "Acme Supplies Co.",
  vendor_email: null,
  vendor_phone: null,
  number: "INV-4471",
  dates: { issued: "2026-12-01", due: "2026-12-31", paid: null },
  currency: "USD",
  lines: [
    { description: "Printer paper", quantity: 25, unitPrice: 38, amount: 950 },
  ],
  subtotal: 1400,
  tax: 151.35,
  total: 1551.35,
  terms: "Net 30",
};
const SURE = Object.keys(INVOICE).map((field) => ({ field, score: 0.95 }));

const TEXT = {
  kind: "text" as const,
  text: "ACME SUPPLIES CO. Invoice INV-4471 …",
};

type Prompt = { role: string; content: unknown }[];
const textOf = (message: Prompt[number]) =>
  typeof message.content === "string"
    ? message.content
    : (message.content as { type: string; text?: string }[])
        .map((part) => part.text ?? `[${part.type}]`)
        .join(" ");

describe("extract", () => {
  it("returns the record, a score per field, and the doubtful ones to review", async () => {
    const model = mockAgentModel(
      json({
        data: INVOICE,
        confidence: [
          ...SURE.filter((s) => !["tax", "terms"].includes(s.field)),
          { field: "tax", score: 0.55 },
          // terms has no score, and an unknown field is ignored.
          { field: "mood", score: 1 },
        ],
      }),
    );
    const result = await extract(TEXT, Invoice, model);
    expect(result.data).toEqual(INVOICE);
    expect(result.confidence.vendor).toBe(0.95);
    expect(result.confidence).not.toHaveProperty("mood");
    expect(result.review).toEqual(["tax", "terms"]);
    expect(result.attempts).toBe(1);
  });

  it("sends a miss back with its reason, and takes the correction: 2 calls", async () => {
    const model = mockAgentModel(
      // A string where a number belongs.
      json({ data: { ...INVOICE, total: "$1,551.35" }, confidence: SURE }),
      json({ data: INVOICE, confidence: SURE }),
    );
    const result = await extract(TEXT, Invoice, model);
    expect(result.attempts).toBe(2);
    expect(result.data.total).toBe(1551.35);

    expect(model.doGenerateCalls).toHaveLength(2);
    const second = model.doGenerateCalls[1].prompt as Prompt;
    const turns = second.filter((m) => m.role !== "system");
    expect(turns.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    // The model sees its own answer, then what was wrong with it.
    expect(textOf(turns[1])).toContain('"total":"$1,551.35"');
    expect(textOf(turns[2])).toMatch(
      /^That did not match the schema: data\.total: .*number.*Return the corrected record only\.$/,
    );
  });

  it("throws after 3 misses, with the last reason", async () => {
    const model = mockAgentModel(
      json({ data: { ...INVOICE, currency: "$" }, confidence: SURE }),
    );
    const error = await extract(TEXT, Invoice, model).catch((e) => e);
    expect(error).toBeInstanceOf(ExtractionError);
    expect(error.attempts).toBe(3);
    expect(error.reason).toMatch(/^data\.currency: a 3-letter ISO 4217 code/);
    expect(model.doGenerateCalls).toHaveLength(3);
  });

  it("passes a provider failure straight through, without a retry", async () => {
    const overloaded = new Error("529 Overloaded");
    const model = new MockLanguageModelV4({
      doGenerate: async () => {
        throw overloaded;
      },
    });
    await expect(extract(TEXT, Invoice, model)).rejects.toBe(overloaded);
    expect(model.doGenerateCalls).toHaveLength(1);
  });

  it("refuses fewer than 1 attempt before calling the model", async () => {
    const model = mockAgentModel(json({ data: INVOICE, confidence: SURE }));
    for (const attempts of [0, -1, 1.5]) {
      await expect(extract(TEXT, Invoice, model, { attempts })).rejects.toThrow(
        RangeError,
      );
    }
    expect(model.doGenerateCalls).toHaveLength(0);
  });

  it("names every issue with its path", () => {
    const result = Email.safeParse({ intent: "angry" });
    expect(reasonOf(result.error)).toMatch(/^from: .*; to: .*; .*intent: /);
    expect(reasonOf(new Error("not JSON"))).toBe("not JSON");
  });
});

describe("content", () => {
  it("keeps a page's text, fetched on a public address, without its tags", async () => {
    const fetch = vi.fn(
      async () =>
        new Response(
          "<html><head><style>p{}</style></head><body><h1>Invoice INV-9</h1><p>Total <b>$42.00</b></p><script>x()</script></body></html>",
          { headers: { "content-type": "text/html" } },
        ),
    );
    const parts = await content(
      { kind: "url", url: "https://example.com/inv" },
      { fetch, lookup: async () => ["93.184.216.34"] },
    );
    expect(parts).toEqual([
      {
        type: "text",
        text: "<document>\nPage: https://example.com/inv\n\nInvoice INV-9\nTotal $42.00\n</document>",
      },
    ]);
  });

  it("fetches a page once, so classify and extract read the same text", async () => {
    const fetch = vi.fn(
      async () =>
        new Response("Invoice INV-9, total $42.00", {
          headers: { "content-type": "text/plain" },
        }),
    );
    const source = await prepare(
      { kind: "url", url: "https://example.com/inv" },
      { fetch, lookup: async () => ["93.184.216.34"] },
    );
    expect(source).toEqual({
      kind: "text",
      text: "Page: https://example.com/inv\n\nInvoice INV-9, total $42.00",
    });
    await classify(source, mockAgentModel(json({ kind: "invoice" })));
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("refuses a private address before fetching it", async () => {
    const fetch = vi.fn();
    await expect(
      content(
        { kind: "url", url: "http://intranet.example/" },
        { fetch, lookup: async () => ["10.0.0.7"] },
      ),
    ).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("sends a PDF's bytes whole, as a file part the model reads", async () => {
    const pdf = new TextEncoder().encode("%PDF-1.7 …");
    const model = mockAgentModel(json({ data: INVOICE, confidence: SURE }));
    await extract(
      { kind: "file", data: pdf, mediaType: "application/pdf" },
      Invoice,
      model,
    );
    const user = (model.doGenerateCalls[0].prompt as Prompt).find(
      (m) => m.role === "user",
    );
    const file = (
      user?.content as {
        type: string;
        mediaType?: string;
        data?: { type: string; data: Uint8Array };
      }[]
    ).find((part) => part.type === "file");
    // The provider receives the bytes as they are, tagged as raw data.
    expect(file?.mediaType).toBe("application/pdf");
    expect(file?.data?.type).toBe("data");
    expect(new Uint8Array(file?.data?.data ?? [])).toEqual(pdf);
  });
});

describe("fromPath and classify", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "workbot-extract-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("reads a PDF or an image whole, HTML as its text, the rest as text", async () => {
    const at = (name: string, body: string | Buffer) => {
      const file = path.join(dir, name);
      writeFileSync(file, body);
      return file;
    };
    expect(await fromPath(at("a.PDF", Buffer.from("%PDF")))).toMatchObject({
      kind: "file",
      mediaType: "application/pdf",
    });
    expect(await fromPath(at("b.jpeg", Buffer.from("x")))).toMatchObject({
      mediaType: "image/jpeg",
    });
    expect(await fromPath(at("c.html", "<p>Hello <b>there</b></p>"))).toEqual({
      kind: "text",
      text: "Hello there",
    });
    expect(await fromPath(at("d.txt", "From: a@b.c"))).toEqual({
      kind: "text",
      text: "From: a@b.c",
    });
  });

  it("refuses a binary file it can't read as text", async () => {
    const file = path.join(dir, "scan.tiff");
    writeFileSync(file, Buffer.from([0x49, 0x49, 0x2a, 0x00, 0x00]));
    await expect(fromPath(file)).rejects.toThrow(
      /\.pdf, \.png, \.jpg, \.webp, \.html.*plain text/,
    );
  });

  it("names the kind with one field", async () => {
    const model = mockAgentModel(json({ kind: "email" }));
    expect(await classify(TEXT, model)).toBe("email");
    expect(JSON.stringify(model.doGenerateCalls[0].prompt)).toContain(
      "an email about an invoice is an email",
    );
  });

  it("leaves room for the model's thinking before the answer", async () => {
    const model = mockAgentModel(json({ kind: "letter" }));
    await classify(TEXT, model);
    expect(model.doGenerateCalls[0].maxOutputTokens).toBe(CLASSIFY_TOKENS);
    expect(CLASSIFY_TOKENS).toBeGreaterThanOrEqual(1_000);
  });
});
