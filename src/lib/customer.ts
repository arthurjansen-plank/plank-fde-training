import { z } from "zod";

import raw from "../../content/customer.json";
import { INTENTS } from "@/lib/document-model";
import { SECTIONS } from "@/lib/knowledge-model";

// The customer WorkBot runs for, as configuration: content/customer.json.
// What varies from one customer to the next lives there; the code reads it.
// The file is parsed when this module loads, so a wrong file fails at start,
// not at the first request. No file or database code: the browser imports it.

const TeamId = z
  .string()
  .regex(/^[a-z]+$/, "A team id is lowercase letters a to z only");

const Team = z.strictObject({
  id: TeamId,
  name: z.string().min(1),
  // What employees ask the team about, for the assistant's "who to ask".
  asks: z.string().min(1),
  // What is filed to the team as a request. A team without it takes none.
  files: z.string().min(1).optional(),
});

// Where a read document is filed. An email can be filed by its intent; a
// document no rule matches goes to the default team.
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
      name: z.string().min(1),
      // What the company is, as a phrase: "a company that sells …".
      is: z.string().min(1),
    }),
    assistant: z.string().min(1),
    teams: z.array(Team).min(1),
    filing: z.array(FilingRule),
    defaultTeam: TeamId,
    // The knowledge base's sections a customer may read: the public chat's.
    customerSections: z.array(z.enum(SECTIONS)).min(1),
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
  });

export type Customer = z.infer<typeof Customer>;

export const customer: Customer = Customer.parse(raw);

// The ids of the teams that take requests, as a phrase for a prompt or a page:
// "operations, finance or support".
export function teamList(of: Customer = customer): string {
  const ids = of.teams.filter((team) => team.files).map((team) => team.id);
  return ids.length < 2
    ? ids.join("")
    : `${ids.slice(0, -1).join(", ")} or ${ids.at(-1)}`;
}
