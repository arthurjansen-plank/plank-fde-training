import { readdirSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  getPolicy,
  isPolicyFile,
  listPolicies,
  searchPolicies,
  searchWords,
  parsePolicy,
} from "@/lib/policies";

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
      "content/policies/expenses.md: front matter between --- lines is missing",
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
      "the file name must be lowercase words joined by hyphens",
    );
  });
});

describe("isPolicyFile", () => {
  it("takes Markdown files but not CLAUDE.md", () => {
    expect(isPolicyFile("travel.md")).toBe(true);
    expect(isPolicyFile("CLAUDE.md")).toBe(false);
    expect(isPolicyFile("notes.txt")).toBe(false);
  });
});

// These read the real files in content/policies/, so a policy with bad
// front matter fails here, not only in the build.
describe("content/policies", () => {
  it("reads every policy file, at least the first 8, sorted by title", async () => {
    const files = readdirSync("content/policies").filter(isPolicyFile);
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

describe("searchPolicies", () => {
  it("keeps a question's meaningful words, singular", () => {
    expect(
      searchWords("Can a support agent approve a $250 refund alone?"),
    ).toEqual(["support", "agent", "approve", "250", "refund", "alone"]);
    expect(searchWords("Who approves refunds?")).toEqual(["approve", "refund"]);
  });

  it("puts the refunds policy first for a refund question, with its lines", async () => {
    const matches = await searchPolicies(
      "Can a support agent approve a $250 refund alone?",
    );
    expect(matches[0].slug).toBe("refunds");
    expect(matches[0].lines.join("\n")).toContain("US$200");
    // Best first.
    const scores = matches.map((m) => m.score);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
  });

  it("counts a word in the title 3 times and each matching line once", async () => {
    const [travel] = await searchPolicies("travel");
    expect(travel.slug).toBe("travel");
    const body = (await getPolicy("travel"))!.body;
    const lines = body
      .split("\n")
      .filter((l) => l.toLowerCase().includes("travel"));
    expect(travel.score).toBe(3 + lines.length);
  });

  it("finds nothing for a question with no policy words", async () => {
    expect(await searchPolicies("the and of")).toEqual([]);
    expect(await searchPolicies("quantum chromodynamics")).toEqual([]);
  });
});
