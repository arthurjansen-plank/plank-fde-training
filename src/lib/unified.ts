import { z } from "zod";

import type { DocumentKind } from "@/lib/document-model";
import type { WorkRequest } from "@/lib/request-model";
import { applyRules } from "@/lib/rules";

// One ticket shape for every source, so the tools and rules are written once.
// Each source maps onto it and keeps its own record whole in raw. This file
// has no database code; the queries live in src/lib/tickets.ts.

export const Ticket = z.object({
  // <provider>:<id at the source>
  id: z.string(),
  source: z.string(),
  number: z.number().int().nullable(),
  title: z.string(),
  body: z.string(),
  state: z.string(),
  assignee: z.string().nullable(),
  labels: z.array(z.string()),
  link: z.string(),
  team: z.string().nullable(),
  teamRule: z.string().nullable(),
  raw: z.record(z.string(), z.unknown()),
  updatedAt: z.date(),
  receivedAt: z.date(),
});
export type Ticket = z.infer<typeof Ticket>;

// Text from outside people is cut to a size, never rejected: one long issue
// must not stop a pull.
const MAX_TITLE = 500;
const MAX_BODY = 65_536;

// A name as a string or as an object with one field, as the REST and GraphQL
// shapes of GitHub differ.
const named = (field: "name" | "login") =>
  z
    .union([z.string(), z.object({ [field]: z.string() })])
    .transform((value) =>
      typeof value === "string"
        ? value
        : (value as Record<string, string>)[field],
    );

const GithubIssue = z.object({
  number: z.number().int(),
  title: z.string().transform((title) => title.slice(0, MAX_TITLE)),
  body: z
    .string()
    .nullish()
    .transform((body) => body?.slice(0, MAX_BODY)),
  state: z.string(),
  labels: z.array(named("name")).nullish(),
  assignees: z.array(named("login")).nullish(),
  assignee: named("login").nullish(),
  updated_at: z.string(),
  // Only an https link is kept; anything else is rebuilt from the number.
  html_url: z
    .string()
    .nullish()
    .transform((url) =>
      url && url.length <= 2048 && url.startsWith("https://") ? url : undefined,
    ),
});

// A GitHub issue, as list_issues returns it or as an `issues` webhook's
// `issue` carries it. source is owner/repo.
export function fromIssue(source: string, issue: unknown): Ticket {
  const parsed = GithubIssue.parse(issue);
  // Routed here, so a list and a webhook agree before the upsert.
  const { record } = applyRules("ticket", {
    title: parsed.title,
    body: parsed.body ?? "",
    team: null,
    teamRule: null,
  });
  return Ticket.parse({
    id: `github:${source}#${parsed.number}`,
    source,
    number: parsed.number,
    title: parsed.title,
    body: parsed.body ?? "",
    state: parsed.state.toLowerCase(),
    assignee: parsed.assignees?.[0] ?? parsed.assignee ?? null,
    labels: parsed.labels ?? [],
    link:
      parsed.html_url ?? `https://github.com/${source}/issues/${parsed.number}`,
    team: record.team,
    teamRule: record.teamRule,
    raw: issue,
    updatedAt: new Date(parsed.updated_at),
    receivedAt: new Date(),
  });
}

// A request filed in WorkBot, linked to its own page.
export function fromRequest(request: WorkRequest): Ticket {
  return Ticket.parse({
    id: `workbot:${request.id}`,
    source: "workbot",
    number: null,
    title: request.title,
    body: request.details,
    state: request.status,
    assignee: null,
    labels: [],
    link: `/requests/${request.id}`,
    team: request.team,
    teamRule: null,
    raw: request,
    // A request records no edit time: its filing time is the latest known.
    updatedAt: new Date(request.createdAt),
    receivedAt: new Date(),
  });
}

// Someone who appears in the data: a login at a source, or a person named in a
// document. One row each (src/lib/contacts.ts).
export const Contact = z.object({
  // login:<source>:<login>, email:<address> or name:<lower-cased name>. The
  // kinds never share a prefix, so a login never merges with a sender.
  id: z.string(),
  kind: z.enum(["login", "person"]),
  name: z.string().nullable(),
  email: z.string().toLowerCase().nullable(),
  phone: z.string().nullable(),
  company: z.string().nullable(),
  source: z.string(),
  raw: z.record(z.string(), z.unknown()),
  seenAt: z.date(),
});
export type Contact = z.infer<typeof Contact>;

export function fromLogin(source: string, login: string): Contact {
  return Contact.parse({
    id: `login:${source}:${login}`,
    kind: "login",
    name: login,
    email: null,
    phone: null,
    company: null,
    source,
    raw: { login },
    seenAt: new Date(),
  });
}

// Text from a document, on one line and cut to a size; blank is the same as not
// there. A sender's line break must not start a line in find_contact's answer.
const stated = z
  .string()
  .nullish()
  .transform(
    (text) =>
      text
        ?.replace(/[\s\p{Cc}]+/gu, " ")
        .trim()
        .slice(0, MAX_TITLE) || null,
  );

// The first address in a field that may hold more than the address.
const address = (text: string | null) =>
  text?.match(/[^\s<>(),;:"@]+@[^\s<>(),;:"@]+(?<!\.)/)?.[0] ?? null;

// "Name <address>", or either one alone.
function mailbox(text: string | null) {
  if (!text) return { name: null, email: null };
  const named = /^([^<]*)<\s*([^<>\s]+@[^<>\s]+)\s*>/.exec(text);
  if (named) {
    const name = named[1].replace(/"/g, "").trim();
    return { name: name || null, email: named[2] };
  }
  return /^[^<>\s]+@[^<>\s]+$/.test(text)
    ? { name: null, email: text }
    : { name: text, email: null };
}

const Sender = z
  .object({ from: stated })
  .transform(({ from }) => ({ ...mailbox(from), phone: null, company: null }));

// Who sent each kind of document; a job posting has no sender.
const SENDERS = {
  invoice: z
    .object({ vendor: stated, vendor_email: stated, vendor_phone: stated })
    .transform((invoice) => ({
      name: invoice.vendor,
      email: address(invoice.vendor_email),
      phone: invoice.vendor_phone,
      company: invoice.vendor,
    })),
  email: Sender,
  letter: Sender,
  job: null,
} satisfies Record<DocumentKind, unknown>;

// Postgres refuses a NUL character in text and jsonb, and one bad value would
// lose the whole batch: drop it from every string in a record.
function withoutNul(value: unknown): unknown {
  if (typeof value === "string") return value.replaceAll("\u0000", "");
  if (Array.isArray(value)) return value.map(withoutNul);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, withoutNul(item)]),
    );
  }
  return value;
}

export function fromDocument(
  kind: DocumentKind,
  record: unknown,
  source: string,
): Contact | null {
  const sender = SENDERS[kind]?.parse(record);
  if (!sender) return null;
  const email = sender.email?.toLowerCase() ?? null;
  if (!email && !sender.name) return null;
  // The phone in E.164 and a company from the email's domain, by the rules.
  const { record: cleaned } = applyRules("contact", { ...sender, email });
  return Contact.parse({
    ...cleaned,
    id: email ? `email:${email}` : `name:${sender.name?.toLowerCase()}`,
    kind: "person",
    email,
    source,
    raw: withoutNul(record),
    seenAt: new Date(),
  });
}
