import { describe, expect, test } from "vitest";

import { applyRules, loadRules, parseRules, rules } from "@/lib/rules";

import nextConfig from "../../../next.config";

const routing = {
  id: "route-finance",
  on: "ticket",
  kind: "route",
  team: "finance",
  words: ["refund"],
};

describe("the rule files", () => {
  test("loads the product's rules, then the customer's", () => {
    expect(rules.map((rule) => rule.id)).toEqual([
      "contact-phone",
      "contact-company",
      "invoice-finance-lead",
      "route-finance",
      "route-support",
      "route-operations",
    ]);
  });

  test("ships the rules and every customer's files to every server route", () => {
    expect(nextConfig.outputFileTracingIncludes?.["/*"]).toEqual([
      "./content/rules.rules",
      "./content/customers/*",
    ]);
  });

  test("names the file, line and column of a typo", () => {
    const file = "content/customers/fieldstone.rules";
    const text = '# routing\nrule a on tikcet: route to finance when "x"';
    expect(() => loadRules([{ file, text }])).toThrow(
      `${file}: Line 2, column 11: `,
    );
  });

  test("refuses an id used in both files", () => {
    const text = "rule p on contact: phone country 1";
    expect(() =>
      loadRules([
        { file: "a.rules", text },
        { file: "b.rules", text },
      ]),
    ).toThrow(/the id is used twice/);
  });

  test("refuses a duplicate id", () => {
    expect(() => parseRules([routing, routing])).toThrow(/route-finance/);
  });

  test("refuses an unknown team", () => {
    expect(() => parseRules([{ ...routing, team: "legal" }])).toThrow(
      /route-finance.*legal/,
    );
  });
});

describe("contacts", () => {
  test("normalizes a phone", () => {
    const { record, changes } = applyRules("contact", {
      phone: "(555) 010-2030",
    });
    expect(record.phone).toBe("+15550102030");
    expect(changes).toEqual([
      {
        rule: "contact-phone",
        field: "phone",
        from: "(555) 010-2030",
        to: "+15550102030",
      },
    ]);
  });

  test("keeps a leading + and its country code", () => {
    const { record } = applyRules("contact", { phone: "+44 20 7946 0958" });
    expect(record.phone).toBe("+442079460958");
  });

  test.each(["010-2030", "555-010-2030 ext. 4", "+1 555 010 2030 x4", ""])(
    "leaves the unreadable number %j",
    (phone) => {
      const { record, changes } = applyRules("contact", { phone });
      expect(record.phone).toBe(phone);
      expect(changes).toEqual([]);
    },
  );

  test("takes the company from the email's domain", () => {
    const { record, changes } = applyRules("contact", {
      email: "ana@Acme.com",
    });
    expect(record.company).toBe("acme.com");
    expect(changes).toEqual([
      {
        rule: "contact-company",
        field: "company",
        from: null,
        to: "acme.com",
      },
    ]);
  });

  test("leaves a company it already has", () => {
    const { record, changes } = applyRules("contact", {
      email: "ana@acme.com",
      company: "Acme Inc",
    });
    expect(record.company).toBe("Acme Inc");
    expect(changes).toEqual([]);
  });

  test.each([
    "gmail.com",
    "outlook.com",
    "hotmail.com",
    "yahoo.com",
    "icloud.com",
  ])("leaves a %s address alone", (domain) => {
    const { record, changes } = applyRules("contact", {
      email: `ana@${domain}`,
    });
    expect(record.company).toBeUndefined();
    expect(changes).toEqual([]);
  });
});

describe("tickets", () => {
  test("routes by the first matching rule", () => {
    const { record, changes } = applyRules("ticket", {
      title: "Refund page shows an error",
    });
    expect(record).toMatchObject({
      team: "finance",
      teamRule: "route-finance",
    });
    expect(changes).toEqual([
      { rule: "route-finance", field: "team", from: null, to: "finance" },
      {
        rule: "route-finance",
        field: "teamRule",
        from: null,
        to: "route-finance",
      },
    ]);
  });

  test("reads the body, plurals and any case", () => {
    const { record } = applyRules("ticket", {
      title: "Help",
      body: "Two CRASHES since Monday",
    });
    expect(record.team).toBe("support");
  });

  test("matches whole words only", () => {
    const { changes } = applyRules("ticket", { title: "Border debugging" });
    expect(changes).toEqual([]);
  });

  test("leaves a routed ticket alone", () => {
    const { record, changes } = applyRules("ticket", {
      title: "Refund",
      team: "operations",
    });
    expect(record.team).toBe("operations");
    expect(changes).toEqual([]);
  });
});

describe("invoices", () => {
  test("flags an invoice over 5,000", () => {
    const { record, changes } = applyRules("invoice", { total: 5000.01 });
    expect(record.flag).toBe("finance_lead");
    expect(changes).toEqual([
      {
        rule: "invoice-finance-lead",
        field: "flag",
        from: null,
        to: "finance_lead",
      },
    ]);
  });

  test("leaves an invoice of 5,000", () => {
    expect(applyRules("invoice", { total: 5000 }).changes).toEqual([]);
  });

  test("a rule that changes nothing adds no change", () => {
    expect(applyRules("contact", { phone: "+15550102030" }).changes).toEqual(
      [],
    );
    expect(
      applyRules("invoice", { total: 9000, flag: "finance_lead" }).changes,
    ).toEqual([]);
  });

  test("does not mutate the input", () => {
    const input = { total: 9000 };
    applyRules("invoice", input);
    expect(input).toEqual({ total: 9000 });
  });
});
