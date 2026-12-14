import { beforeAll, describe, expect, it } from "vitest";

import { indexKnowledge } from "@/lib/knowledge";
import { customerSections, knowledgeTools } from "@/lib/knowledge-tools";
import type { Tool } from "@/lib/tool";

// find, ls, cat and grep over the real documents, indexed by words on the
// in-memory Postgres (PGlite) of vitest.config.mts.

const byName = (tools: Tool[]) =>
  Object.fromEntries(tools.map((t) => [t.name, t])) as Record<
    "find" | "ls" | "cat" | "grep",
    Tool
  >;

const employee = byName(knowledgeTools());
const customer = byName(knowledgeTools({ sections: customerSections }));

beforeAll(async () => {
  await indexKnowledge();
});

describe("find", () => {
  it("returns up to 10 hits with their paths and scores, best first", async () => {
    const text = await employee.find.run({
      query: "Who can approve a refund over $1,000?",
    });
    const lines = text.split("\n");
    expect(lines[0]).toMatch(/^\d+ hits, ranked by words:$/);
    expect(lines[1]).toMatch(
      /^1\. policies\/refunds#who-can-refund-what \(score 0?\.\d+\)$/,
    );
    expect(lines[2]).toMatch(/^ {3}Refunds › Who can refund what: /);
    expect(text.match(/^\d+\. /gm)?.length).toBeLessThanOrEqual(10);
  });

  it("returns only what a customer may see", async () => {
    const text = await customer.find.run({ query: "VPN password laptop" });
    for (const [, path] of text.matchAll(/^\d+\. (\S+)/gm)) {
      expect(path).toMatch(/^(faq|policies)\//);
    }
  });

  it("says so when nothing matches", async () => {
    expect(await employee.find.run({ query: "how do I?" })).toMatch(
      /^Nothing matches/,
    );
  });
});

describe("ls", () => {
  it("lists every section at the root for employees, only faq and policies for customers", async () => {
    expect(await employee.ls.run({ path: "/" })).toBe(
      [
        "policies/ (9 documents)",
        "manuals/ (12 documents)",
        "it/ (12 documents)",
        "faq/ (10 documents)",
        "people/ (9 documents)",
      ].join("\n"),
    );
    // The path defaults to the root: run() applies the schema's default.
    expect(await customer.ls.run({})).toBe(
      "policies/ (9 documents)\nfaq/ (10 documents)",
    );
  });

  it("lists a section's documents and a document's sections", async () => {
    const faq = await customer.ls.run({ path: "faq" });
    expect(faq).toContain(
      "faq/refunds: Questions about refunds. How long a refund takes",
    );
    const refunds = await customer.ls.run({ path: "/policies/refunds/" });
    expect(refunds.split("\n")).toEqual([
      expect.stringMatching(/^Refunds \(policies\/refunds\), owner \w+/),
      "policies/refunds#who-can-refund-what  Who can refund what",
      "policies/refunds#how-to-refund  How to refund",
      "policies/refunds#what-we-don-t-refund  What we don't refund",
    ]);
  });
});

describe("cat", () => {
  it("reads one section by its path, as find gives it", async () => {
    const text = await customer.cat.run({
      path: "policies/refunds#who-can-refund-what",
    });
    expect(text).toMatch(
      /^# Refunds › Who can refund what \(policies\/refunds#who-can-refund-what\)\n\n/,
    );
    expect(text).toContain("**US$200** per order");
    expect(text).not.toContain("How to refund");
  });

  it("accepts the heading as written, and reads a whole document", async () => {
    expect(
      await customer.cat.run({ path: "policies/refunds#How to refund" }),
    ).toContain("60 days");
    const whole = await employee.cat.run({ path: "it/vpn" });
    expect(whole).toMatch(/^# Connecting to the company VPN \(it\/vpn\)/);
    expect(whole).toContain("## Sessions that time out");
  });
});

describe("grep", () => {
  it("finds an exact phrase, with each line's section path", async () => {
    const text = await customer.grep.run({ pattern: "restocking fee" });
    expect(text).toContain(
      "faq/refunds#why-is-my-refund-less-than-what-i-paid:",
    );
    expect(text).not.toContain("manuals/");
    expect(await employee.grep.run({ pattern: "restocking fee" })).toContain(
      "manuals/returns-processing#",
    );
  });

  it("searches one document when given its path", async () => {
    const text = await employee.grep.run({
      pattern: "FieldLink",
      path: "it/vpn",
    });
    expect(text.split("\n").every((l) => l.startsWith("it/vpn#"))).toBe(true);
  });
});

describe("a path outside the allowed sections", () => {
  // The same answer as a path that doesn't exist: a customer can't even
  // learn the document is there.
  it.each([
    ["ls", { path: "manuals" }],
    ["ls", { path: "people/payroll" }],
    ["cat", { path: "it/vpn" }],
    [
      "cat",
      { path: "manuals/billing-tool#issuing-a-refund-in-the-billing-tool" },
    ],
    ["grep", { pattern: "FieldLink", path: "it/vpn" }],
  ] as const)("%s %j is not found for a customer", async (name, input) => {
    await expect(customer[name].run(input)).rejects.toThrow(/^Nothing at "/);
  });

  it("is the same error as a path that doesn't exist", async () => {
    const outside = customer.cat.run({ path: "it/vpn" });
    const missing = customer.cat.run({ path: "faq/no-such-question" });
    await expect(outside).rejects.toThrow(
      'Nothing at "it/vpn". Run ls with path "/" to see the sections, or find to search.',
    );
    await expect(missing).rejects.toThrow(
      /^Nothing at "faq\/no-such-question"/,
    );
  });

  it("rejects paths that try to leave the folder", async () => {
    await expect(employee.cat.run({ path: "../package" })).rejects.toThrow(
      /^Nothing at/,
    );
    await expect(employee.ls.run({ path: "policies/../../" })).rejects.toThrow(
      /^Nothing at/,
    );
  });
});
