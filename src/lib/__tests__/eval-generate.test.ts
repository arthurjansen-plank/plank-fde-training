import { describe, expect, it } from "vitest";

import { GoldenCase, IntakeCase } from "@/lib/eval";
import {
  chatCandidates,
  inTurn,
  leafFields,
  type RequestRow,
  triageCandidates,
} from "@/lib/eval-generate";
import { type KnowledgeDocument } from "@/lib/knowledge";
import { mockObjectModel } from "@/test/mock-model";

describe("inTurn", () => {
  it("takes the first of each group, then the second", () => {
    expect(inTurn([["a1", "a2"], ["b1"], ["c1", "c2"]], 5)).toEqual([
      "a1",
      "b1",
      "c1",
      "a2",
      "c2",
    ]);
  });

  it("stops when the groups run out", () => {
    expect(inTurn([["a"], []], 5)).toEqual(["a"]);
  });
});

describe("leafFields", () => {
  it("gives each plain value by its path, and leaves lists out", () => {
    expect(
      leafFields({
        vendor: "Acme",
        dates: { due: "2026-12-31", issued: null },
        total: 12.5,
        lines: [{ amount: 1 }],
      }),
    ).toEqual({ vendor: "Acme", "dates.due": "2026-12-31", total: 12.5 });
  });
});

const request = (
  id: string,
  team: RequestRow["team"],
  priority: RequestRow["priority"],
): RequestRow => ({
  id: `${id}0000000-0000-0000-0000-000000000000`,
  title: `Title ${id}`,
  details: id === "b" ? "" : `Details ${id}`,
  team,
  priority,
});

describe("triageCandidates", () => {
  it("labels real requests, one per team and priority in turn", () => {
    const cases = triageCandidates(
      [
        request("a", "finance", "high"),
        request("b", "operations", "low"),
        request("c", "operations", "low"),
      ],
      2,
    );

    expect(cases.map((c) => [c.team, c.priority])).toEqual([
      ["operations", "low"],
      ["finance", "high"],
    ]);
    expect(cases[0].message).toBe("Title b");
    expect(cases[1].message).toBe("Title a\n\nDetails a");
    for (const c of cases) {
      expect(IntakeCase.parse(c)).toEqual(c);
      expect(c.source).toBe("trace");
    }
  });
});

describe("chatCandidates", () => {
  it("writes a synthetic case per document, the sections in turn", async () => {
    const doc = (section: string, slug: string) =>
      ({
        path: `${section}/${slug}`,
        section,
        slug,
        body: "## Limits\n\nUp to US$200.",
      }) as KnowledgeDocument;
    const model = mockObjectModel({
      question: "How much can I refund?",
      criteria: ["Says US$200.", "Names policies/refunds."],
      mustNotContain: ["US$500 without approval"],
    });

    const cases = await chatCandidates(
      [doc("faq", "a"), doc("faq", "b"), doc("policies", "c")],
      2,
      model,
    );

    expect(cases.map((c) => c.id)).toEqual(["gen-faq-a", "gen-policies-c"]);
    for (const c of cases) {
      expect(GoldenCase.parse(c)).toEqual(c);
      expect(c.source).toBe("synthetic");
    }
  });
});
