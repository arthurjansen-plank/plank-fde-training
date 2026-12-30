import * as ohm from "ohm-js";
import { z, type ZodError } from "zod";

import { customer } from "@/lib/customer";

// The rule table as text: a person reads it in a diff, a model can write it,
// and this one grammar reads it into Rule objects, which checkRules checks.
// rules.ts loads the .rules files with it. See docs/config.md.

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

export const checkRules = (input: unknown): Rule[] => Rules.parse(input);

export const RULE_GRAMMAR = String.raw`
  Rules {
    Table = Rule*

    Rule = PhoneRule | CompanyRule | RouteRule | FlagRule
    PhoneRule = ruleKw ident onKw contactKw ":" phoneKw countryKw digits
    CompanyRule = ruleKw ident onKw contactKw ":" companyKw fromKw emailKw Except?
    Except = exceptKw NonemptyListOf<string, ",">
    RouteRule = ruleKw ident onKw ticketKw ":" routeKw toKw ident whenKw NonemptyListOf<string, ",">
    FlagRule = ruleKw ident onKw invoiceKw ":" flagKw ident whenKw totalKw overKw number

    ruleKw (rule) = "rule" ~nameChar
    onKw (on) = "on" ~nameChar
    contactKw (contact) = "contact" ~nameChar
    ticketKw (ticket) = "ticket" ~nameChar
    invoiceKw (invoice) = "invoice" ~nameChar
    phoneKw (phone) = "phone" ~nameChar
    countryKw (country) = "country" ~nameChar
    companyKw (company) = "company" ~nameChar
    fromKw (from) = "from" ~nameChar
    emailKw (email) = "email" ~nameChar
    exceptKw (except) = "except" ~nameChar
    routeKw (route) = "route" ~nameChar
    toKw (to) = "to" ~nameChar
    whenKw (when) = "when" ~nameChar
    flagKw (flag) = "flag" ~nameChar
    totalKw (total) = "total" ~nameChar
    overKw (over) = "over" ~nameChar
    keyword = ruleKw | onKw | contactKw | ticketKw | invoiceKw | phoneKw
      | countryKw | companyKw | fromKw | emailKw | exceptKw | routeKw | toKw
      | whenKw | flagKw | totalKw | overKw

    ident (a name) = ~keyword nameChar+
    nameChar = letter | digit | "-" | "_"

    string (a string in double quotes) = "\"" character* "\""
    character = "\\" ("\"" | "\\") -- escape
      | ~("\"" | "\\" | "\n" | "\r") any -- plain

    digits (digits) = digit+ ~nameChar
    number (a number) = "-"? digit+ ("." digit+)? exponent? ~nameChar
    exponent = ("e" | "E") ("+" | "-")? digit+

    space += comment
    comment = "#" (~"\n" any)*
  }
`;

const grammar = ohm.grammar(RULE_GRAMMAR);

export class RuleSyntaxError extends Error {
  override name = "RuleSyntaxError";

  constructor(
    readonly line: number,
    readonly column: number,
    reason: string,
  ) {
    super(`Line ${line}, column ${column}: ${reason}`);
  }
}

// A rule as written, and where each field the checks can refuse starts.
type Written = {
  rule: Record<string, unknown>;
  at: Record<string, number>;
  itemsAt: number[];
};

const start = (node: ohm.Node) => node.source.startIdx;

const semantics = grammar.createSemantics();

// A string as written, without its quotes and escapes.
const unquoted = (node: ohm.Node) =>
  node.sourceString.slice(1, -1).replace(/\\(["\\])/g, "$1");

const items = (list: ohm.Node) => list.asIteration().children;

function written(
  id: ohm.Node,
  fields: Record<string, unknown>,
  at: Record<string, ohm.Node> = {},
  listed: ohm.Node[] = [],
): Written {
  return {
    rule: { id: id.sourceString, ...fields },
    at: Object.fromEntries(
      Object.entries({ id, ...at }).map(([field, node]) => [
        field,
        start(node),
      ]),
    ),
    itemsAt: listed.map(start),
  };
}

semantics.addOperation<Written>("written", {
  Rule(rule) {
    return rule.written();
  },
  PhoneRule(_rule, id, _on, _contact, _colon, _phone, _country, code) {
    return written(
      id,
      { on: "contact", kind: "phone", countryCode: code.sourceString },
      { countryCode: code },
    );
  },
  CompanyRule(_rule, id, _on, _contact, _colon, _company, _from, _email, but) {
    const domains: ohm.Node[] = but.children[0]?.domains() ?? [];
    return written(
      id,
      {
        on: "contact",
        kind: "company_from_email",
        personalDomains: domains.map(unquoted),
      },
      {},
      domains,
    );
  },
  RouteRule(_rule, id, _on, _ticket, _colon, _route, _to, team, _when, list) {
    const words = items(list);
    return written(
      id,
      {
        on: "ticket",
        kind: "route",
        team: team.sourceString,
        words: words.map(unquoted),
      },
      { team },
      words,
    );
  },
  FlagRule(
    _rule,
    id,
    _on,
    _invoice,
    _colon,
    _flag,
    flag,
    _when,
    _total,
    _over,
    over,
  ) {
    return written(
      id,
      {
        on: "invoice",
        kind: "flag_over",
        over: Number(over.sourceString),
        flag: flag.sourceString,
      },
      { over },
    );
  },
});

semantics.addOperation<ohm.Node[]>("domains", {
  Except(_except, list) {
    return items(list);
  },
});

semantics.addOperation<Written[]>("table", {
  Table(rules) {
    return rules.children.map((rule) => rule.written());
  },
});

function errorAt(text: string, index: number, reason: string) {
  const lines = text.slice(0, index).split("\n");
  return new RuleSyntaxError(lines.length, lines.at(-1)!.length + 1, reason);
}

export function parseRules(text: string): Rule[] {
  const match = grammar.match(text);
  if (match.failed()) {
    throw errorAt(
      text,
      match.getRightmostFailurePosition(),
      `expected ${match.getExpectedText()}`,
    );
  }
  const table: Written[] = semantics(match).table();
  try {
    return checkRules(table.map(({ rule }) => rule));
  } catch (error) {
    // The first thing the engine's checks refuse, placed back in the text.
    const issue = (error as ZodError).issues?.[0];
    if (!issue) throw error;
    const [index, field, item] = issue.path;
    const { at, itemsAt } = table[Number(index)];
    const position = itemsAt[Number(item)] ?? at[String(field)] ?? at.id;
    throw errorAt(text, position, issue.message);
  }
}

// A name or a string the grammar can't read back is refused, not written wrong.
function name(value: string) {
  if (grammar.match(value, "ident").succeeded()) return value;
  throw new Error(`${JSON.stringify(value)} can't be written as a name`);
}

function quoted(value: string) {
  if (/[\n\r]/.test(value))
    throw new Error(`${JSON.stringify(value)} can't be written on one line`);
  return `"${value.replace(/["\\]/g, "\\$&")}"`;
}

const list = (values: string[]) => values.map(quoted).join(", ");

function print(rule: Rule) {
  const head = `rule ${name(rule.id)} on ${rule.on}:`;
  switch (rule.kind) {
    case "phone":
      return `${head} phone country ${rule.countryCode}`;
    case "company_from_email": {
      const domains = rule.personalDomains;
      const except = domains.length ? ` except ${list(domains)}` : "";
      return `${head} company from email${except}`;
    }
    case "route":
      return `${head} route to ${name(rule.team)} when ${list(rule.words)}`;
    case "flag_over":
      return `${head} flag ${name(rule.flag)} when total over ${rule.over}`;
  }
}

export const printRules = (rules: Rule[]): string =>
  rules.map(print).join("\n");
