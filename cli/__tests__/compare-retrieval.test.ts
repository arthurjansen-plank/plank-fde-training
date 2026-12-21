import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";

import { compareRetrieval, QUESTIONS } from "@/lib/compare-retrieval";

import { pickQuestions } from "../compare-retrieval";

// Keeps the real questions and formatting; only the model calls are faked.
vi.mock("@/lib/compare-retrieval", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/compare-retrieval")>()),
  compareRetrieval: vi.fn(),
}));
vi.mock("@/lib/web-chat", () => ({ chatModel: vi.fn() }));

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

describe("the command", () => {
  const argv = process.argv;

  afterEach(() => {
    process.argv = argv;
    vi.restoreAllMocks();
    vi.mocked(compareRetrieval).mockReset();
  });

  it("runs nothing when the file is only imported", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    // Arguments main() would accept, so a missing guard reaches the model.
    process.argv = ["node", "vitest", "--words"];
    vi.resetModules();
    await import("../compare-retrieval");

    expect(compareRetrieval).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });

  it("names a picked question by its own number on every line", async () => {
    const answer = {
      answer: "No idea.",
      trail: [],
      steps: 1,
      tokens: { input: 1, output: 1, dollars: 0 },
      grade: { correct: false, stated: [false], cites: false },
    };
    vi.mocked(compareRetrieval).mockImplementation(async ({ onPair }) => {
      const pair = { question: QUESTIONS[2], topK: answer, agent: answer };
      onPair?.(pair, 0);
      return [pair];
    });
    const lines: string[] = [];
    vi.spyOn(console, "log").mockImplementation((line) => {
      lines.push(String(line));
    });
    const exit = vi
      .spyOn(process, "exit")
      .mockImplementation(() => undefined as never);

    // As the command line would: the file is the script being run.
    const script = fileURLToPath(
      new URL("../compare-retrieval.ts", import.meta.url),
    );
    process.argv = ["node", script, "--words", "--only", "3"];
    vi.resetModules();
    await import("../compare-retrieval");
    await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(0));

    const output = lines.join("\n");
    expect(output).toContain("━━ Q3.");
    expect(output).toContain("top-5 wrong: Q3");
    expect(output).toContain("analyst wrong: Q3");
    // The row under the pair and the one under "By question".
    expect(output.match(/^\s*Q3 /gm)).toHaveLength(2);
    expect(output).not.toMatch(/\bQ1\b/);
  });
});
