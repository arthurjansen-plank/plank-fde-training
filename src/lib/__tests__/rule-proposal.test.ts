import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { customer } from "@/lib/customer";
import { query } from "@/lib/db";
import { saveDocument } from "@/lib/documents";
import { createRequest } from "@/lib/requests";
import { parseRules } from "@/lib/rule-language";
import { approve, dryRun, proposeRule } from "@/lib/rule-proposal";
import { type Rule, rules } from "@/lib/rules";
import { upsertTickets } from "@/lib/tickets";
import { fromIssue } from "@/lib/unified";
import { mockAgentModel, mockTextModel } from "@/test/mock-model";

const teams = customer.teams.map((team) => team.id);
const options = { rules, teams };

const LINE =
  'rule route-passwords on ticket: route to operations when "password"';
const ROUTE: Rule = {
  id: "route-passwords",
  on: "ticket",
  kind: "route",
  team: "operations",
  words: ["password"],
};

const prompts = (model: { doGenerateCalls: { prompt: unknown }[] }) =>
  model.doGenerateCalls.map((call) => JSON.stringify(call.prompt));

describe("proposeRule", () => {
  it("returns the rule and its printed line", async () => {
    const model = mockTextModel(`  ${LINE}\n`);
    expect(await proposeRule("Passwords go to ops", model, options)).toEqual({
      ok: true,
      rule: ROUTE,
      line: LINE,
    });
    const [prompt] = prompts(model);
    expect(prompt).toContain("RouteRule");
    expect(prompt).toContain("title, body, team");
    expect(prompt).toContain("route-finance");
    expect(prompt).toContain(teams.join(", "));
  });

  it("sends the parse error back once, then takes the fixed line", async () => {
    const model = mockAgentModel(
      { say: LINE.replace("ticket", "tikcet") },
      { say: LINE },
    );
    const result = await proposeRule("Passwords go to ops", model, options);
    expect(result).toMatchObject({ ok: true, line: LINE });
    expect(model.doGenerateCalls).toHaveLength(2);
    expect(prompts(model)[1]).toContain("expected invoice, ticket, or contact");
  });

  it("returns the refusal on NONE", async () => {
    const model = mockTextModel("NONE");
    expect(await proposeRule("Be nicer", model, options)).toEqual({
      ok: false,
      refused: true,
    });
    expect(model.doGenerateCalls).toHaveLength(1);
  });

  it("refuses a team the customer lacks after one retry", async () => {
    const model = mockTextModel(LINE.replace("operations", "legal"));
    const result = await proposeRule("Passwords go to legal", model, options);
    expect(result).toMatchObject({
      ok: false,
      error: expect.stringContaining('no team "legal"'),
    });
    expect(model.doGenerateCalls).toHaveLength(2);
  });

  it.each([
    ["a taken id", LINE.replace("route-passwords", "route-finance"), "taken"],
    ["2 rules", `${LINE}\n${LINE.replace("passwords", "logins")}`, "one rule"],
    ["no rule", "# nothing", "one rule"],
  ])("refuses %s", async (_name, line, reason) => {
    const result = await proposeRule("x", mockTextModel(line), options);
    expect(result).toMatchObject({
      ok: false,
      error: expect.stringContaining(reason),
    });
  });
});

const issue = (number: number, title: string) =>
  fromIssue("acme/app", {
    number,
    title,
    body: "",
    state: "open",
    updated_at: `2026-01-0${number}T00:00:00Z`,
  });

describe("dryRun", () => {
  beforeEach(async () => {
    await query("DELETE FROM tickets");
  });

  it("dry-runs a routing rule on 2 stored tickets", async () => {
    await upsertTickets([
      issue(1, "Password reset please"),
      issue(2, "Lunch menu"),
      // Routed by a shipped rule, which counts as unset.
      issue(3, "Password page shows an error"),
    ]);
    expect(await dryRun(ROUTE)).toEqual([
      {
        id: "github:acme/app#3",
        field: "team",
        from: "support",
        to: "operations",
      },
      { id: "github:acme/app#1", field: "team", from: null, to: "operations" },
    ]);
    expect(await dryRun(ROUTE, { limit: 1 })).toHaveLength(1);
    // The shipped rules are back afterwards.
    expect(rules.map((rule) => rule.id)).toContain("route-finance");
    expect(rules).not.toContainEqual(ROUTE);
  });

  it("leaves a ticket whose team a person set", async () => {
    await upsertTickets([
      { ...issue(1, "Password"), team: "finance", teamRule: null },
    ]);
    expect(await dryRun(ROUTE)).toEqual([]);
  });

  it("reads stored contacts", async () => {
    await query("DELETE FROM contacts");
    await query(
      `INSERT INTO contacts (id, kind, email, source, raw, seen_at)
       VALUES ('email:a@acme.com', 'person', 'a@acme.com', 'inbox', '{}', now())`,
    );
    expect(
      await dryRun({
        id: "c",
        on: "contact",
        kind: "company_from_email",
        personalDomains: [],
      }),
    ).toEqual([
      { id: "email:a@acme.com", field: "company", from: null, to: "acme.com" },
    ]);
  });

  it("reads stored invoices", async () => {
    const request = await createRequest({
      title: "Pay an invoice",
      details: "",
      team: "finance",
      priority: "low",
    });
    const document = { name: "a.pdf", confidence: {}, review: [] };
    const big = await saveDocument(request.id, {
      ...document,
      kind: "invoice",
      data: { total: 900 },
    });
    await saveDocument(request.id, {
      ...document,
      kind: "letter",
      data: { total: 900 },
    });
    expect(
      await dryRun({
        id: "f",
        on: "invoice",
        kind: "flag_over",
        over: 500,
        flag: "lead",
      }),
    ).toEqual([{ id: big.id, field: "flag", from: null, to: "lead" }]);
  });
});

describe("approve", () => {
  let root: string;
  const file = () => path.join(root, "content", "customers", "acme.rules");
  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), "rules-"));
    mkdirSync(path.dirname(file()), { recursive: true });
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it("approves into the file, one line longer, and it still parses", () => {
    // No newline at the end: the rule must still start its own line.
    const before = '# Rules\nrule a on ticket: route to finance when "x"';
    writeFileSync(file(), before);
    expect(approve(ROUTE, { customerId: "acme", root })).toBe(file());
    const after = readFileSync(file(), "utf8");
    expect(after).toBe(`${before}\n${LINE}\n`);
    expect(parseRules(after)).toHaveLength(2);
  });

  it("creates a missing file with a comment line", () => {
    approve(ROUTE, { customerId: "acme", root });
    expect(readFileSync(file(), "utf8")).toMatch(/^#[^\n]*\nrule /);
  });

  it("leaves the file as it was when it no longer parses", () => {
    writeFileSync(file(), `${LINE}\n`);
    expect(() => approve(ROUTE, { customerId: "acme", root })).toThrow(
      "used twice",
    );
    expect(readFileSync(file(), "utf8")).toBe(`${LINE}\n`);
  });

  it("removes a file it created when the rule doesn't parse", () => {
    expect(() =>
      approve({ ...ROUTE, team: "legal" }, { customerId: "acme", root }),
    ).toThrow("no team");
    expect(existsSync(file())).toBe(false);
  });
});
