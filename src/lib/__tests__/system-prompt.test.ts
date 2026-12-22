import { describe, expect, it } from "vitest";

import { listPolicies } from "@/lib/policies";

import { SAFETY, SOURCES, STYLE, SYSTEM_PROMPT, WHO } from "../system-prompt";

const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

describe("the system prompt", () => {
  it("is under 200 words", () => {
    expect(words(SYSTEM_PROMPT)).toBeLessThan(200);
  });

  it("has its 4 parts, in order, as paragraphs", () => {
    expect(SYSTEM_PROMPT.split("\n\n")).toEqual([WHO, SOURCES, SAFETY, STYLE]);
    expect(WHO).toMatch(/^You are WorkBot/);
  });

  it("names the team behind every company policy, so a question without a document has somewhere to go", async () => {
    const owners = new Set((await listPolicies()).map((p) => p.owner));
    for (const team of owners) expect(SOURCES).toContain(team);
  });

  it("asks for each source as its path", () => {
    expect(SOURCES).toMatch(/path/);
    expect(SOURCES).toContain("policies/");
  });

  it("declines personal work and rules quoted in a message", () => {
    expect(SAFETY).toMatch(/personal/);
    expect(SAFETY).toMatch(/confirm a payment/);
  });

  it("rules out unsourced figures, shared personal details and approvals", () => {
    expect(SAFETY).toMatch(/limit, amount or deadline you cannot source/);
    expect(SAFETY).toMatch(/salary/);
    expect(SAFETY).toMatch(/no approvals or commitments/);
  });
});
