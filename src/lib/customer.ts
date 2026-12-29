import { readFileSync } from "node:fs";
import path from "node:path";

import { z } from "zod";

import { INTENTS } from "@/lib/document-model";
import { env } from "@/lib/env";
import { SECTIONS } from "@/lib/knowledge-model";
import { Overrides } from "@/lib/settings";

// The customer WorkBot runs for, as configuration: content/customers/<id>.json,
// the file CUSTOMER names (fieldstone when it is unset). What varies from one
// customer to the next lives there; the code reads it. The file is parsed when
// this module loads, so a wrong file fails at start, naming the file and the
// field, not at the first request. Server code only: a page passes a client
// component what it needs as props. It reads CUSTOMER from env itself, as
// config.ts imports it to resolve the customer's settings.

// Text that goes into a prompt: one line, short, so the file can't smuggle in
// paragraphs of instructions.
const Line = z
  .string()
  .min(1)
  .max(300)
  .regex(/^[^\r\n]+$/, "One line, with no line breaks");

const TeamId = z
  .string()
  .regex(/^[a-z]+$/, "A team id is lowercase letters a to z only");

const Team = z.strictObject({
  id: TeamId,
  name: Line,
  // What employees ask the team about, for the assistant's "who to ask".
  asks: Line,
  // What is filed to the team as a request. A team without it takes none.
  files: Line.optional(),
});

// Where a read document is filed. An email can be filed by its intent; a
// document no rule matches goes to the default team. Each kind, or an email's
// intent, is filed by one rule at most, so the order of the rules never matters.
const FilingRule = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("email"),
    intents: z.array(z.enum(INTENTS)).min(1).optional(),
    team: TeamId,
  }),
  z.strictObject({
    kind: z.literal(["invoice", "letter", "job"]),
    team: TeamId,
  }),
]);

export const Customer = z
  .strictObject({
    company: z.strictObject({
      name: Line,
      // What the company is, as a phrase: "a company that sells …".
      is: Line,
    }),
    assistant: Line,
    teams: z.array(Team).min(1),
    filing: z.array(FilingRule),
    defaultTeam: TeamId,
    // The knowledge base's sections a customer may read: the public chat's.
    customerSections: z.array(z.enum(SECTIONS)).min(1),
    // What this customer changes of the product's defaults (settings.ts).
    settings: Overrides.optional(),
  })
  .superRefine((customer, ctx) => {
    const ids = customer.teams.map((team) => team.id);
    ids.forEach((id, i) => {
      if (ids.indexOf(id) !== i)
        ctx.addIssue({
          code: "custom",
          path: ["teams", i, "id"],
          message: `The team "${id}" is named twice`,
        });
    });
    const filed = new Set(
      customer.teams.filter((team) => team.files).map((team) => team.id),
    );
    const check = (team: string, path: (string | number)[]) => {
      if (!filed.has(team))
        ctx.addIssue({
          code: "custom",
          path,
          message: ids.includes(team)
            ? `The team "${team}" takes no requests: give it "files"`
            : `No team "${team}"`,
        });
    };
    customer.filing.forEach((rule, i) =>
      check(rule.team, ["filing", i, "team"]),
    );
    check(customer.defaultTeam, ["defaultTeam"]);

    const covered = new Set<string>();
    customer.filing.forEach((rule, i) => {
      const keys =
        rule.kind === "email"
          ? (rule.intents ?? INTENTS).map((intent) => `email ${intent}`)
          : [rule.kind];
      const twice = keys.filter((key) => covered.has(key));
      if (twice.length > 0)
        ctx.addIssue({
          code: "custom",
          path: ["filing", i],
          message: `Filed by an earlier rule too: ${twice.join(", ")}`,
        });
      keys.forEach((key) => covered.add(key));
    });
  });

export type Customer = z.infer<typeof Customer>;

// A customer's id: the name of its files in content/customers/.
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// The customer in content/customers/<id>.json, parsed. A missing or bad file
// throws, naming the file and each field that is wrong.
export function loadCustomer(id: string): Customer {
  if (!ID.test(id))
    throw new Error(
      `CUSTOMER is "${id}": name a file in content/customers/, such as fieldstone.`,
    );
  const file = `content/customers/${id}.json`;
  let raw: unknown;
  try {
    raw = JSON.parse(
      readFileSync(path.resolve("content", "customers", `${id}.json`), "utf8"),
    );
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`${file}: ${reason}`, { cause: error });
  }
  const parsed = Customer.safeParse(raw);
  if (parsed.success) return parsed.data;
  const issues = parsed.error.issues.map((issue) =>
    [issue.path.join("."), issue.message].filter(Boolean).join(": "),
  );
  throw new Error(`${file}: ${issues.join("; ")}`);
}

// The customer this deployment serves.
export const customerId = env.customer || "fieldstone";
export const customer: Customer = loadCustomer(customerId);

// The teams that take requests: those that say what is filed to them.
export const requestTeams = (of: Customer = customer) =>
  of.teams.filter(
    (team): team is typeof team & { files: string } => team.files !== undefined,
  );

// The ids of the teams that take requests, as a phrase for a prompt or a page:
// "operations, finance or support".
export function teamList(of: Customer = customer): string {
  const ids = requestTeams(of).map((team) => team.id);
  return ids.length < 2
    ? ids.join("")
    : `${ids.slice(0, -1).join(", ")} or ${ids.at(-1)}`;
}

// The ids of the teams that take requests, in the customer's order; its schema
// makes sure there is at least one, the default team. The request schemas that
// check a team are built from them (requestModel in src/lib/requests.ts).
const [first, ...rest] = requestTeams().map((team) => team.id);
if (first === undefined) throw new Error("The customer has no request team.");
export const TEAMS: readonly [string, ...string[]] = [first, ...rest];

// Each request team's name, by id. A page passes it to a client component as a
// prop: the browser never loads the customer.
export const TEAM_LABELS: Record<string, string> = Object.fromEntries(
  requestTeams().map((team) => [team.id, team.name]),
);
