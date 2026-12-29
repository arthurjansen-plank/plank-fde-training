import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  parseRules,
  printRules,
  type Rule,
  RuleSyntaxError,
} from "@/lib/rule-language";

const read = (file: string) =>
  readFileSync(new URL(`../../../content/${file}`, import.meta.url), "utf8");

const table = parseRules(
  read("rules.rules") + read("customers/fieldstone.rules"),
);

const phone = "rule p on contact: phone country 1";
const company = "rule c on contact: company from email";
const route = 'rule r on ticket: route to finance when "invoice"';
const flag = "rule f on invoice: flag finance_lead when total over 5000";

function failure(text: string): RuleSyntaxError {
  try {
    parseRules(text);
  } catch (error) {
    if (error instanceof RuleSyntaxError) return error;
    throw error;
  }
  throw new Error("parsed without an error");
}

describe("the dependency", () => {
  it("runs one way: the language never imports the rules that load it", () => {
    const source = readFileSync(
      new URL("../rule-language.ts", import.meta.url),
      "utf8",
    );
    expect(source).not.toMatch(/["'](@\/lib|\.)\/rules["']/);
  });
});

describe("parseRules", () => {
  it("parses the rules table printed and gives it back", () => {
    expect(parseRules(printRules(table))).toEqual(table);
  });

  it("names the line and column of a typo", () => {
    const error = failure(
      'rule a on ticket: route to finance when "x"\nrule b on tikcet: route to finance when "y"',
    );
    expect(error.line).toBe(2);
    expect(error.column).toBe(11);
    expect(error.message).toMatch(/^Line 2, column 11: expected .*ticket/);
  });

  it("parses a phone rule", () => {
    expect(parseRules(phone)).toEqual([
      { id: "p", on: "contact", kind: "phone", countryCode: "1" },
    ]);
  });

  it("parses a company rule with no exception", () => {
    expect(parseRules(company)).toEqual([
      {
        id: "c",
        on: "contact",
        kind: "company_from_email",
        personalDomains: [],
      },
    ]);
  });

  it("parses a company rule's exceptions", () => {
    expect(
      parseRules(`${company} except "gmail.com", "outlook.com"`),
    ).toMatchObject([{ personalDomains: ["gmail.com", "outlook.com"] }]);
  });

  it("parses a route rule with several words", () => {
    expect(parseRules(`${route}, "payment"`)).toEqual([
      {
        id: "r",
        on: "ticket",
        kind: "route",
        team: "finance",
        words: ["invoice", "payment"],
      },
    ]);
  });

  it("parses a flag rule", () => {
    expect(parseRules(flag)).toEqual([
      {
        id: "f",
        on: "invoice",
        kind: "flag_over",
        over: 5000,
        flag: "finance_lead",
      },
    ]);
  });

  it.each([-5, 0.5, 1e21, 1e-7])("reads and prints the total %s", (over) => {
    const rules: Rule[] = [
      { id: "f", on: "invoice", kind: "flag_over", over, flag: "x" },
    ];
    expect(parseRules(printRules(rules))).toEqual(rules);
  });

  it('reads the escapes \\" and \\\\', () => {
    const text = String.raw`${company} except "a\"b", "c\\d"`;
    expect(parseRules(text)).toMatchObject([
      { personalDomains: ['a"b', "c\\d"] },
    ]);
    expect(parseRules(printRules(parseRules(text)))).toEqual(parseRules(text));
  });

  it("refuses any other escape", () => {
    expect(failure(String.raw`${company} except "a\n"`).line).toBe(1);
  });

  it("refuses a string that runs onto the next line", () => {
    expect(failure(`${company} except "a\nb"`).line).toBe(1);
  });

  it("skips comments, but not a # inside a string", () => {
    const text = `# first\n${phone} # after a rule\n${company} except "#x" # last`;
    expect(parseRules(text)).toMatchObject([
      { id: "p" },
      { personalDomains: ["#x"] },
    ]);
  });

  it.each(["", "   \n\n", "# nothing here"])("reads %j as no rules", (text) => {
    expect(parseRules(text)).toEqual([]);
  });

  it.each(["rule", "on", "ticket", "total", "except", "when"])(
    "refuses the keyword %s as a name",
    (word) => {
      const error = failure(phone.replace(" p ", ` ${word} `));
      expect([error.line, error.column]).toEqual([1, 6]);
    },
  );

  it("accepts a name that only starts with a keyword", () => {
    expect(parseRules(phone.replace(" p ", " on-call "))).toMatchObject([
      { id: "on-call" },
    ]);
  });

  it("refuses a keyword run into the next word", () => {
    expect(failure(phone.replace("country 1", "country1")).line).toBe(1);
  });

  it("points at a repeated id", () => {
    const error = failure(`${phone}\n${phone}`);
    expect([error.line, error.column]).toEqual([2, 6]);
    expect(error.message).toBe(
      'Line 2, column 6: Rule "p": the id is used twice',
    );
  });

  it("points at an unknown team", () => {
    const error = failure(route.replace("finance", "legal"));
    expect([error.line, error.column]).toEqual([1, 28]);
    expect(error.message).toContain('no team "legal"');
  });

  it("points at a word the engine can't take", () => {
    const error = failure(`${route},\n  "Pay.*"`);
    expect([error.line, error.column]).toEqual([2, 3]);
    expect(error.message).toContain("letters a to z");
  });

  it("points at an empty domain", () => {
    const error = failure(`${company} except "a.com", ""`);
    expect([error.line, error.column]).toEqual([1, 55]);
  });

  it("points at a bad country code", () => {
    const error = failure(phone.replace("country 1", "country 0"));
    expect([error.line, error.column]).toEqual([1, 34]);
  });
});

describe("printRules", () => {
  it("writes one line per rule, in order", () => {
    const lines = printRules(table).split("\n");
    expect(lines.map((line) => line.split(" ")[1])).toEqual(
      table.map((rule) => rule.id),
    );
  });

  it("writes each kind as it is read", () => {
    const text = [
      phone,
      `${company} except "gmail.com", "outlook.com"`,
      `${route}, "payment"`,
      flag,
    ].join("\n");
    expect(printRules(parseRules(text))).toBe(text);
  });

  it("writes no rules as a blank text", () => {
    expect(printRules([])).toBe("");
  });

  it.each(["two words", "rule", "", " p", "p "])(
    "refuses to print the id %j",
    (id) => {
      expect(() => printRules([{ ...table[0], id }])).toThrow(
        "can't be written",
      );
    },
  );

  it("refuses to print a string with a line break", () => {
    const rules: Rule[] = [
      {
        id: "c",
        on: "contact",
        kind: "company_from_email",
        personalDomains: ["a\nb"],
      },
    ];
    expect(() => printRules(rules)).toThrow("can't be written");
  });
});

// docs/config.md shows rules and errors: run them, so they can't go stale.
describe("docs/config.md", () => {
  const docs = readFileSync(
    new URL("../../../docs/config.md", import.meta.url),
    "utf8",
  );
  const blocks = [...docs.matchAll(/^```\w*\n([\s\S]*?)^```$/gm)].map((block) =>
    block[1].trim(),
  );

  it("starts with the rule language", () => {
    expect(docs.match(/^## .*$/m)?.[0]).toBe("## Rule language");
  });

  it("gives one example per kind that parses", () => {
    const examples = blocks.find((block) => block.startsWith("rule "));
    expect(parseRules(examples ?? "").map((rule) => rule.kind)).toEqual([
      "phone",
      "company_from_email",
      "route",
      "flag_over",
    ]);
  });

  it("shows errors as they read", () => {
    const typo = `${route}\nrule b on tikcet: route to finance when "y"`;
    expect(blocks).toContain(failure(typo).message);
    expect(blocks).toContain(failure(`${phone}\n${phone}`).message);
  });
});
