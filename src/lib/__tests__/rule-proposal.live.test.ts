import { describe, expect, it } from "vitest";

import { customer } from "@/lib/customer";
import { parseRules } from "@/lib/rule-language";
import { proposeRule } from "@/lib/rule-proposal";
import { aiModel } from "@/lib/routing";
import { applyRules, rules } from "@/lib/rules";

// Rule proposal on the real API: run with npm run test:live, never npm test.

const MODEL = "claude-haiku-5-5";

describe("proposeRule() on the real API", () => {
  it("the real model writes a routing rule that parses and routes to the right team", async () => {
    const result = await proposeRule(
      "Tickets about password resets go to operations.",
      aiModel("anthropic", MODEL),
      { rules, teams: customer.teams.map((team) => team.id) },
    );
    if (!result.ok) throw new Error(JSON.stringify(result));
    console.info("line:", result.line);
    expect(parseRules(result.line)).toEqual([result.rule]);

    // The new rule alone, on such a ticket.
    const saved = rules.splice(0, rules.length, result.rule);
    try {
      const { record } = applyRules("ticket", {
        title: "Password reset",
        body: "I need a password reset for my account.",
        team: null,
      });
      expect(record.team).toBe("operations");
    } finally {
      rules.splice(0, rules.length, ...saved);
    }
  });
});
