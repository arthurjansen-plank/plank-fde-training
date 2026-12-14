import { readdirSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { isDocumentFile } from "@/lib/knowledge";
import { getPolicy, listPolicies, parsePolicy } from "@/lib/policies";

const valid = `---
title: Expenses
summary: What the company pays back.
owner: Finance
updated: 2026-11-02
---

## What we pay back

Meals with customers.
`;

describe("parsePolicy", () => {
  it("reads the front matter and keeps the Markdown body", () => {
    expect(parsePolicy("expenses", valid)).toEqual({
      slug: "expenses",
      title: "Expenses",
      summary: "What the company pays back.",
      owner: "Finance",
      updated: "2026-11-02",
      body: "## What we pay back\n\nMeals with customers.",
    });
  });

  it("fails when the front matter is missing", () => {
    expect(() => parsePolicy("expenses", "## No front matter")).toThrow(
      "content/knowledge/policies/expenses.md: front matter between --- lines is missing",
    );
  });

  it("names every missing or invalid field", () => {
    const source = "---\ntitle: Expenses\nupdated: last week\n---\nBody";
    expect(() => parsePolicy("expenses", source)).toThrow(
      /summary: .*; owner: .*; updated: updated must be a date/,
    );
  });

  it("rejects fields the schema does not know", () => {
    const source = valid.replace(
      "owner: Finance",
      "owner: Finance\ndraft: true",
    );
    expect(() => parsePolicy("expenses", source)).toThrow(/draft/);
  });

  it("fails on YAML that does not parse", () => {
    const source = "---\ntitle: [unclosed\n---\nBody";
    expect(() => parsePolicy("expenses", source)).toThrow(
      "front matter is not valid YAML",
    );
  });

  it("rejects file names that are not lowercase-hyphen slugs", () => {
    expect(() => parsePolicy("Remote_Work", valid)).toThrow(
      "named with lowercase words joined by hyphens",
    );
  });
});

// These read the real files in content/knowledge/policies/, so a policy
// with bad front matter fails here, not only in the build.
describe("content/knowledge/policies", () => {
  it("reads every policy file, at least the first 8, sorted by title", async () => {
    const files = readdirSync("content/knowledge/policies").filter(
      isDocumentFile,
    );
    const policies = await listPolicies();
    expect(files.length).toBeGreaterThanOrEqual(8);
    expect(policies).toHaveLength(files.length);
    const titles = policies.map((policy) => policy.title);
    expect(titles).toEqual([...titles].sort((a, b) => a.localeCompare(b)));
    expect(policies.map((policy) => policy.slug)).toContain("expenses");
    expect(policies.map((policy) => policy.slug)).toContain("travel");
  });

  it("returns a policy with its body", async () => {
    const policy = await getPolicy("travel");
    expect(policy?.title).toBe("Travel");
    expect(policy?.body).toContain("## Before you book");
  });

  it("returns null for an unknown slug", async () => {
    expect(await getPolicy("no-such-policy")).toBeNull();
  });

  it("returns null for a slug that tries to leave the folder", async () => {
    expect(await getPolicy("../../package")).toBeNull();
  });
});
