import { io } from "next/cache";
import type { LanguageModel } from "ai";
import { z } from "zod";

import { type Customer, customer } from "@/lib/customer";
import { query } from "@/lib/db";
import {
  type DocumentData,
  type DocumentKind,
  KINDS,
  schemas,
} from "@/lib/document-model";
import {
  classify,
  extract,
  type MediaType,
  prepare,
  type Source,
} from "@/lib/extract";
import type { WebOptions } from "@/lib/web";
import {
  type NewRequestInput,
  type Priority,
  type Team,
  type WorkRequest,
} from "@/lib/request-model";
import { createRequest, deleteRequest } from "@/lib/requests";

// Documents that file their own requests. A document that arrives (a PDF,
// an image, a text or a page) is classified, extracted with its kind's
// schema (src/lib/extract.ts), and filed for the right team. The record
// stays on the request with its doubtful fields marked, so a person checks
// those and trusts the rest.
//
//   source ──classify──▶ kind ──extract(schemas[kind])──▶ record
//                                                         │
//                       request (toRequest) ◀─────────────┤
//                       documents row ◀───────────────────┘
//
// It is Anthropic's routing workflow: a cheap first pass names the kind,
// and the kind picks the specialized second pass.

// --- the request a document becomes --------------------------------------------

export type ReadDocument = {
  [K in DocumentKind]: { kind: K; data: DocumentData[K] };
}[DocumentKind];

const MAX_TITLE = 120;
export const KIND_NAMES: Record<DocumentKind, string> = {
  invoice: "Invoice",
  email: "Email",
  letter: "Letter",
  job: "Job posting",
};
const MAX_DETAILS = 2000;
// The cut never splits an emoji (a surrogate pair) in two.
const clip = (text: string, max: number) => {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1).replace(/[\uD800-\uDBFF]$/, "");
  return `${cut.trimEnd()}…`;
};

// 1551.35 → "1,551.35"
const money = (amount: number) =>
  amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const lines = (...parts: (string | false | null | undefined)[]) =>
  parts.filter(Boolean).join("\n");

// The team a read document is filed to: the customer's first filing rule for
// its kind (and, for an email, its intent), else the default team.
export function teamFor(document: ReadDocument, of: Customer = customer): Team {
  const rule = of.filing.find((rule) => {
    if (rule.kind !== document.kind) return false;
    if (rule.kind !== "email" || !rule.intents) return true;
    return (
      document.kind === "email" && rule.intents.includes(document.data.intent)
    );
  });
  return rule?.team ?? of.defaultTeam;
}

// What a read document asks of the company, as a request, filed by teamFor;
// an email's urgency is the priority.
export function toRequest(document: ReadDocument): NewRequestInput {
  let title: string;
  let details: string;
  const team = teamFor(document);
  let priority: Priority = "medium";

  switch (document.kind) {
    case "invoice": {
      const d = document.data;
      title = `Pay ${d.vendor} invoice${d.number ? ` ${d.number}` : ""}, ${d.currency} ${money(d.total)}`;
      if (d.dates.paid) title = `Record paid ${title.slice("Pay ".length)}`;
      details = lines(
        d.dates.due && `Due ${d.dates.due}.`,
        d.dates.paid && `Paid ${d.dates.paid}.`,
        d.terms && `Terms: ${d.terms}.`,
        ...d.lines.map(
          (line) =>
            `- ${line.description}: ${d.currency} ${money(line.amount)}`,
        ),
      );
      break;
    }
    case "email": {
      const d = document.data;
      title = d.subject ?? d.actions[0] ?? `Email from ${d.from}`;
      priority = d.urgency;
      details = lines(
        `From ${d.from} (${d.intent}).`,
        ...d.actions.map((action) => `- ${action}`),
      );
      break;
    }
    case "letter": {
      const d = document.data;
      title = d.requested ?? d.subject ?? d.summary;
      details = lines(
        d.from && `From ${d.from}${d.date ? `, ${d.date}` : ""}.`,
        d.summary,
      );
      break;
    }
    case "job": {
      const d = document.data;
      title = `Job posting: ${d.title}${d.company ? ` at ${d.company}` : ""}`;
      priority = "low";
      details = lines(
        `${d.workplace}${d.location ? `, ${d.location}` : ""}.`,
        ...d.responsibilities.map((item) => `- ${item}`),
      );
      break;
    }
  }
  return {
    // A request's title needs 3 characters; a bare "Hi" gives way to the kind.
    title: clip(
      title.trim().length >= 3
        ? title.trim()
        : `${KIND_NAMES[document.kind]} from a document`,
      MAX_TITLE,
    ),
    details: clip(details, MAX_DETAILS),
    team,
    priority,
  };
}

// --- the documents table ---------------------------------------------------------

export const StoredDocument = z.object({
  id: z.uuid(),
  requestId: z.uuid(),
  kind: z.enum(KINDS),
  name: z.string().min(1).max(200),
  data: z.record(z.string(), z.unknown()),
  confidence: z.record(z.string(), z.number()),
  review: z.array(z.string()),
  createdAt: z.date(),
});
export type StoredDocument = z.infer<typeof StoredDocument>;

export const NewDocument = StoredDocument.pick({
  kind: true,
  name: true,
  data: true,
  confidence: true,
  review: true,
});
export type NewDocument = z.infer<typeof NewDocument>;

// jsonb comes back parsed from pg and PGlite; a string is parsed here.
const json = (value: unknown) =>
  typeof value === "string" ? JSON.parse(value) : value;

function toDocument(row: Record<string, unknown>): StoredDocument {
  return StoredDocument.parse({
    id: row.id,
    requestId: row.request_id,
    kind: row.kind,
    name: row.name,
    data: json(row.data),
    confidence: json(row.confidence),
    review: json(row.review),
    createdAt: new Date(String(row.created_at)),
  });
}

const COLUMNS =
  "id, request_id, kind, name, data, confidence, review, created_at";

// Keeps a read document on its request. Throws when the request doesn't
// exist (the foreign key). Given an id it already has, it returns that
// record unchanged, so a workflow step that runs again attaches once.
export async function saveDocument(
  requestId: string,
  input: NewDocument,
  id: string = crypto.randomUUID(),
): Promise<StoredDocument> {
  const { kind, name, data, confidence, review } = NewDocument.parse(input);
  const rows = await query(
    `INSERT INTO documents (id, request_id, kind, name, data, confidence, review, created_at)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7::jsonb, $8)
     ON CONFLICT (id) DO UPDATE SET id = documents.id
     RETURNING ${COLUMNS}`,
    [
      z.uuid().parse(id),
      requestId,
      kind,
      name,
      JSON.stringify(data),
      JSON.stringify(confidence),
      JSON.stringify(review),
      new Date().toISOString(),
    ],
  );
  return toDocument(rows[0]);
}

// A request's documents, newest first. Reads at request time.
export async function listDocuments(
  requestId: string,
): Promise<StoredDocument[]> {
  await io();
  if (!z.uuid().safeParse(requestId).success) return [];
  const rows = await query(
    `SELECT ${COLUMNS} FROM documents
     WHERE request_id = $1
     ORDER BY created_at DESC, seq DESC`,
    [requestId],
  );
  return rows.map(toDocument);
}

const DocumentRecord = StoredDocument.pick({ kind: true, data: true }).extend({
  request_id: z.uuid(),
});
export type DocumentRecord = z.infer<typeof DocumentRecord>;

// Every stored document's record, newest first: the ticket sync takes the
// senders from them.
export async function documentRecords(limit = 1000): Promise<DocumentRecord[]> {
  const rows = await query(
    `SELECT kind, data, request_id FROM documents
     ORDER BY created_at DESC, seq DESC LIMIT $1`,
    [limit],
  );
  return rows.map((row) =>
    DocumentRecord.parse({ ...row, data: json(row.data) }),
  );
}

// --- an uploaded file ------------------------------------------------------------------

// A PDF or a photo of a page is well under this; a larger file is refused
// before it reaches the model.
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const ACCEPT = ".pdf,image/png,image/jpeg,image/webp";

// Each format by its first bytes: what the file is, whatever its name or
// the browser's type say.
const ascii = (bytes: Uint8Array, at: number, text: string) =>
  [...text].every((char, i) => bytes[at + i] === char.charCodeAt(0));

export function sniff(bytes: Uint8Array): MediaType | undefined {
  if (ascii(bytes, 0, "%PDF-")) return "application/pdf";
  if (
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every(
      (b, i) => bytes[i] === b,
    )
  ) {
    return "image/png";
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return "image/jpeg";
  if (ascii(bytes, 0, "RIFF") && ascii(bytes, 8, "WEBP")) return "image/webp";
  return undefined;
}

// An uploaded file as a Source, or why it can't be one. Its media type comes
// from its bytes (sniff), so a file renamed .pdf, or sent with a made-up
// type, doesn't reach the model as a PDF.
export async function fileSource(
  file: File,
): Promise<{ source: Extract<Source, { kind: "file" }> } | { error: string }> {
  if (file.size === 0) return { error: "The file is empty." };
  if (file.size > MAX_FILE_BYTES) {
    return {
      error: `The file is larger than ${MAX_FILE_BYTES / 1024 / 1024} MB.`,
    };
  }
  const data = new Uint8Array(await file.arrayBuffer());
  const mediaType = sniff(data);
  if (!mediaType) return { error: "Send a PDF, PNG, JPEG or WebP file." };
  return { source: { kind: "file", data, mediaType } };
}

// The time a document may take, under the route's and the page's
// maxDuration (120 s), so a slow model ends in a message, not a cut-off.
export const INGEST_SECONDS = 110;

// Whether an error is the deadline's abort (AbortSignal.timeout), as the AI
// SDK passes it on or wraps it.
export function isTimeout(error: unknown): boolean {
  for (let e = error; e instanceof Error; e = e.cause) {
    if (e.name === "TimeoutError") return true;
  }
  return false;
}

// --- ingest ------------------------------------------------------------------------

export type Ingested = { request: WorkRequest; document: StoredDocument };

// The whole intake: classify, extract with the kind's schema, file the
// request, keep the record on it. A page is fetched once (prepare) for both
// model calls. Throws when the model's record never fits (ExtractionError)
// or the page can't be read, or the record can't be kept; nothing is filed
// then.
export async function ingest(
  source: Source,
  name: string,
  model: LanguageModel,
  options: { signal?: AbortSignal; web?: WebOptions } = {},
): Promise<Ingested> {
  const ready = await prepare(source, options.web);
  const kind = await classify(ready, model, options);
  const schema: z.ZodObject = schemas[kind];
  const result = await extract(ready, schema, model, options);
  // The record fits schemas[kind]: extract validated it.
  const read = { kind, data: result.data } as ReadDocument;

  const request = await createRequest(toRequest(read));
  try {
    const document = await saveDocument(request.id, {
      kind,
      name: clip(name.trim() || "document", 200),
      data: result.data,
      confidence: result.confidence,
      review: result.review,
    });
    return { request, document };
  } catch (error) {
    // A request without its record would hide the fields to check: the two
    // are kept together or not at all.
    await deleteRequest(request.id);
    throw error;
  }
}
