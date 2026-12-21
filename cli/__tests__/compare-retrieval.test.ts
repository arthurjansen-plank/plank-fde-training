import { describe, expect, it } from "vitest";

import { QUESTIONS } from "@/lib/compare-retrieval";

import { pickQuestions } from "../compare-retrieval";

describe("pickQuestions", () => {
  it("--only must name one of the 10 questions", () => {
    for (const only of ["99", "abc", "0", "11", "1.5", ""]) {
      expect(() => pickQuestions(only)).toThrow(/--only.*1 to 10/);
    }
    expect(pickQuestions("3")).toEqual([{ n: 3, question: QUESTIONS[2] }]);
  });

  it("gives all 10, numbered from 1, without --only", () => {
    expect(pickQuestions(undefined)).toEqual(
      QUESTIONS.map((question, i) => ({ n: i + 1, question })),
    );
  });
});
