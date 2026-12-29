import { z } from "zod";

import raw from "../../content/rules.json";
import { customer } from "@/lib/customer";

// What has a right answer is decided here, by an ordered rule, before the model
// sees the record: content/rules.json, parsed when this module loads. It works
// on plain records, and returns every change so it can be stored with them.

const id = z.string().min(1);
// Lowercase letters only: each word goes into a regular expression as it is.
const Word = z.string().regex(/^[a-z]+$/, "A word is letters a to z only");

const Rule = z.discriminatedUnion("kind", [
  z.strictObject({
    id,
    on: z.literal("contact"),
    kind: z.literal("phone"),
    countryCode: z.string().regex(/^[1-9]\d{0,2}$/),
  }),
  z.strictObject({
    id,
    on: z.literal("contact"),
    kind: z.literal("company_from_email"),
    personalDomains: z.array(z.string().min(1)),
  }),
  z.strictObject({
    id,
    on: z.literal("ticket"),
    kind: z.literal("route"),
    team: z.string(),
    words: z.array(Word).min(1),
  }),
  z.strictObject({
    id,
    on: z.literal("invoice"),
    kind: z.literal("flag_over"),
    over: z.number(),
    flag: z.string().min(1),
  }),
]);

export type Rule = z.infer<typeof Rule>;

const Rules = z.array(Rule).superRefine((list, ctx) => {
  const teams = new Set(customer.teams.map((team) => team.id));
  const seen = new Set<string>();
  list.forEach((rule, i) => {
    if (seen.has(rule.id))
      ctx.addIssue({
        code: "custom",
        path: [i, "id"],
        message: `Rule "${rule.id}": the id is used twice`,
      });
    seen.add(rule.id);
    if (rule.kind === "route" && !teams.has(rule.team))
      ctx.addIssue({
        code: "custom",
        path: [i, "team"],
        message: `Rule "${rule.id}": no team "${rule.team}"`,
      });
  });
});

export const parseRules = (input: unknown): Rule[] => Rules.parse(input);

export const rules = parseRules(raw);

type Data = Record<string, unknown>;

export type Change = {
  rule: string;
  field: string;
  from: unknown;
  to: unknown;
};

const text = (value: unknown) => (typeof value === "string" ? value : "");

// E.164, or undefined for a number it can't read. Letters (an extension, a
// vanity number) make it unreadable: dropping them would change the number.
function e164(phone: string, countryCode: string): string | undefined {
  const trimmed = phone.trim();
  if (/\p{L}/u.test(trimmed)) return undefined;
  const digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("+"))
    return /^[1-9]\d{7,14}$/.test(digits) ? `+${digits}` : undefined;
  return digits.length === 10 ? `+${countryCode}${digits}` : undefined;
}

// The fields a rule would set on the record; none when it doesn't apply.
function decide(rule: Rule, record: Data): Data {
  switch (rule.kind) {
    case "phone": {
      const phone = e164(text(record.phone), rule.countryCode);
      return phone ? { phone } : {};
    }
    case "company_from_email": {
      if (text(record.company).trim()) return {};
      const domain = /^[^\s@]+@([^\s@]+\.[^\s@]+)$/
        .exec(text(record.email).trim())?.[1]
        .toLowerCase();
      return domain && !rule.personalDomains.includes(domain)
        ? { company: domain }
        : {};
    }
    case "route": {
      if (record.team) return {};
      const words = new RegExp(`\\b(${rule.words.join("|")})(e?s)?\\b`, "i");
      return words.test(`${text(record.title)}\n${text(record.body)}`)
        ? { team: rule.team, teamRule: rule.id }
        : {};
    }
    case "flag_over":
      return typeof record.total === "number" && record.total > rule.over
        ? { flag: rule.flag }
        : {};
  }
}

export function applyRules(on: Rule["on"], input: Data) {
  const record: Data = { ...input };
  const changes: Change[] = [];
  for (const rule of rules) {
    if (rule.on !== on) continue;
    for (const [field, to] of Object.entries(decide(rule, record))) {
      if (record[field] === to) continue;
      // null, not undefined: a change is stored as JSON, which drops undefined.
      changes.push({ rule: rule.id, field, from: record[field] ?? null, to });
      record[field] = to;
    }
  }
  return { record, changes };
}
