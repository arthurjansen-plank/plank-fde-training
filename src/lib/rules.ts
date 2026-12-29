import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { customerId } from "@/lib/customer";

import {
  checkRules,
  parseRules as readRules,
  type Rule,
} from "@/lib/rule-language";

// What has a right answer is decided here, by an ordered rule, before the model
// sees the record: the .rules files, read when this module loads. It works on
// plain records, and returns every change so it can be stored with them.

export { checkRules as parseRules, type Rule };

// Each file is parsed on its own, so an error names it; then the whole list is
// checked, for an id used in 2 files.
export function loadRules(sources: { file: string; text: string }[]): Rule[] {
  return checkRules(
    sources.flatMap(({ file, text }) => {
      try {
        return readRules(text);
      } catch (error) {
        throw new Error(`${file}: ${(error as Error).message}`, {
          cause: error,
        });
      }
    }),
  );
}

// The product's rules, then the customer's routing rules, beside its file
// (content/customers/<id>.rules; a customer may have none). The paths stay
// under content/, so the build traces those files and not the whole project.
const customerRules = path.resolve(
  "content",
  "customers",
  `${customerId}.rules`,
);
export const rules = loadRules([
  {
    file: "content/rules.rules",
    text: readFileSync(path.resolve("content", "rules.rules"), "utf8"),
  },
  ...(existsSync(customerRules)
    ? [
        {
          file: `content/customers/${customerId}.rules`,
          text: readFileSync(customerRules, "utf8"),
        },
      ]
    : []),
]);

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
