import { z } from "zod";

// The 4 kinds of document WorkBot reads, as Zod schemas the model fills in
// (src/lib/extract.ts): an invoice, an email, a letter or filled form, and a
// job posting. One schema serves Anthropic (a tool or structured outputs)
// and OpenAI (strict JSON Schema) through the AI SDK.
//
// The rules for every field:
// - describe() says what goes in it, in words the model can apply;
// - nullable() where a document may not say it: null, never a guess;
// - enums for the fixed vocabularies, each value explained;
// - dates as YYYY-MM-DD and amounts as plain numbers, which Zod checks, so a
//   "Dec 1" or a "$1,551.35" goes back to the model with the reason.
//
// Safe to import anywhere: no model, no database.

const DATE = /^\d{4}-\d{2}-\d{2}$/;

const date = (what: string) =>
  z
    .string()
    .regex(DATE, "a date as YYYY-MM-DD")
    .nullable()
    .describe(
      `${what}, as YYYY-MM-DD (convert "Dec 1, 2026" or "01/12/2026" by the document's own conventions). null when the document doesn't state it.`,
    );

// describe() goes last, after nullable(), so the JSON Schema carries the
// description on the field itself rather than inside its anyOf.
const amountRule = (what: string) =>
  `${what}, as a plain number in the document's currency: no symbol, no thousands separator (1551.35, not "$1,551.35").`;
const amount = (what: string) => z.number().describe(amountRule(what));
const maybeAmount = (what: string) =>
  z
    .number()
    .nullable()
    .describe(`${amountRule(what)} null when the document doesn't state it.`);

// A missing key reads as null: records saved before these fields are parsed
// again (src/inngest/document-approval.ts). The model's JSON Schema still
// requires them.
const maybeContact = (what: string) =>
  z
    .preprocess((value) => value ?? null, z.string().nullable())
    .describe(`${what}. null when the document doesn't state it.`);

// --- invoice -----------------------------------------------------------------

export const InvoiceLine = z.object({
  description: z
    .string()
    .describe("What was sold or done, in the invoice's words."),
  quantity: z
    .number()
    .nullable()
    .describe("How many, as a number. null when the line gives none."),
  unitPrice: maybeAmount("The price of one"),
  amount: amount("The line's total"),
});

export const Invoice = z.object({
  vendor: z
    .string()
    .describe(
      "Who issued the invoice and is to be paid: the company's name as printed, without its address.",
    ),
  vendor_email: maybeContact(
    "The email address of who issued the invoice, as printed. Not the customer's address",
  ),
  vendor_phone: maybeContact(
    "The phone number of who issued the invoice, as printed. Not the customer's number",
  ),
  number: z
    .string()
    .nullable()
    .describe(
      'The invoice number exactly as printed, with its prefix ("INV-4471"). null when there is none.',
    ),
  dates: z
    .object({
      issued: date("When the invoice was issued"),
      due: date("When payment is due"),
      paid: date("When it was paid, for a receipt or an invoice marked paid"),
    })
    .describe("The invoice's dates."),
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/, "a 3-letter ISO 4217 code")
    .describe(
      'The ISO 4217 code of the amounts: USD for "$" or "US$", EUR for "€", GBP for "£", BRL for "R$".',
    ),
  lines: z
    .array(InvoiceLine)
    .describe("Each line item, in order. Not the subtotal, tax or total rows."),
  subtotal: maybeAmount("The total before tax"),
  tax: maybeAmount("The tax (VAT, sales tax), all rates together"),
  total: amount("The amount to pay, with tax"),
  terms: z
    .string()
    .nullable()
    .describe(
      'The payment terms as written ("Net 30", "Due on receipt", "Paid in full"). null when none are stated.',
    ),
});
export type Invoice = z.infer<typeof Invoice>;

// --- email -------------------------------------------------------------------

export const INTENTS = [
  "question",
  "request",
  "information",
  "complaint",
] as const;
export const URGENCIES = ["low", "medium", "high"] as const;

export const Email = z.object({
  from: z
    .string()
    .describe(
      'The sender, as the From line gives them: "Name <address>", or whichever of the two is there.',
    ),
  to: z
    .array(z.string())
    .describe("Each recipient on the To line, one per item, in the same form."),
  subject: z
    .string()
    .nullable()
    .describe(
      "The subject line, without Re: or Fwd:. null when there is none.",
    ),
  intent: z
    .enum(INTENTS)
    .describe(
      "Why it was sent, judged by the whole email. complaint: something went wrong (damaged, late, wrong, broken, overcharged), even if it also asks for a fix or a refund. question: it asks for an answer or an explanation, and nothing went wrong. request: it asks someone to do something (approve, send, book, pay, grant leave), and nothing went wrong; a reminder that a payment is overdue is a request. information: it only tells, an FYI or an announcement, and asks nothing.",
    ),
  actions: z
    .array(z.string())
    .describe(
      'What the email asks someone to do, one short imperative line each ("Send a replacement chair by Friday"). Empty when it asks nothing.',
    ),
  urgency: z
    .enum(URGENCIES)
    .describe(
      "high: something is blocked or harmed now, or a deadline is today or tomorrow, or the sender says urgent. low: no deadline and nobody waiting, such as an FYI. medium: everything else.",
    ),
});
export type Email = z.infer<typeof Email>;

// --- letter or filled form ---------------------------------------------------

export const FormField = z.object({
  label: z
    .string()
    .describe("The field's label or the fact's name, as printed."),
  value: z
    .string()
    .nullable()
    .describe(
      "What was filled in or stated, as written. null when the field is blank.",
    ),
});

export const Letter = z.object({
  from: z
    .string()
    .nullable()
    .describe(
      "Who wrote it or filled it in: a name, and the organization when given.",
    ),
  to: z
    .string()
    .nullable()
    .describe(
      "Who it is addressed to: a person, a team or an organization. null when not stated.",
    ),
  date: date("The date it was written or signed"),
  subject: z
    .string()
    .nullable()
    .describe(
      'The subject or the form\'s title ("Re: Lease renewal", "Visitor registration"). null when there is none.',
    ),
  summary: z.string().describe("What it says, in 1 or 2 plain sentences."),
  fields: z
    .array(FormField)
    .describe(
      "For a form, every field with its value, in order. For a letter, the key facts it states (a reference number, an amount, a date, an address). Empty when there are none.",
    ),
  requested: z
    .string()
    .nullable()
    .describe(
      "What it asks the reader to do, in one sentence. null when it asks nothing.",
    ),
});
export type Letter = z.infer<typeof Letter>;

// --- job posting -------------------------------------------------------------

export const WORKPLACES = ["remote", "hybrid", "onsite"] as const;

export const JobPosting = z.object({
  title: z.string().describe("The job title, exactly as posted."),
  company: z
    .string()
    .nullable()
    .describe("The hiring company. null when the posting doesn't name it."),
  location: z
    .string()
    .nullable()
    .describe(
      'Where the job is ("Lisbon, Portugal"), or the region a remote job is open to. null when not stated.',
    ),
  salary: z
    .object({
      min: z
        .number()
        .nullable()
        .describe("The lowest pay in the range, as a plain number."),
      max: z
        .number()
        .nullable()
        .describe(
          "The highest pay in the range; the same as min for a single figure.",
        ),
      currency: z
        .string()
        .regex(/^[A-Z]{3}$/, "a 3-letter ISO 4217 code")
        .nullable()
        .describe("The ISO 4217 code of the pay (USD, EUR, GBP, BRL)."),
      period: z
        .enum(["hour", "month", "year"])
        .nullable()
        .describe("What the pay is per: hour, month or year."),
    })
    .describe("The pay range. All 4 are null when the posting gives no pay."),
  requirements: z
    .array(z.string())
    .describe(
      "What a candidate must have or know (skills, years, degrees, languages), one per item, as written.",
    ),
  responsibilities: z
    .array(z.string())
    .describe("What the person will do in the job, one per item, as written."),
  workplace: z
    .enum(WORKPLACES)
    .describe(
      "Where the work happens. remote: fully from home or anywhere, even with an occasional trip. hybrid: some days in an office and some at home. onsite: at the workplace every day; the default when the posting names only an office or a site.",
    ),
});
export type JobPosting = z.infer<typeof JobPosting>;

// --- the 4 kinds -------------------------------------------------------------

export const schemas = {
  invoice: Invoice,
  email: Email,
  letter: Letter,
  job: JobPosting,
} as const;

export type DocumentKind = keyof typeof schemas;
export const KINDS = Object.keys(schemas) as DocumentKind[];

export type DocumentData = {
  [K in DocumentKind]: z.infer<(typeof schemas)[K]>;
};

// What each kind is, in words a classifier can apply (src/lib/extract.ts).
export const KIND_LABELS: Record<DocumentKind, string> = {
  invoice:
    "an invoice or a receipt: a bill for goods or services, with amounts",
  email: "an email: a message with From, To and Subject lines",
  letter:
    "a letter or a filled form: a formal letter, a notice, or a form with fields filled in",
  job: "a job posting: a role a company is hiring for",
};
