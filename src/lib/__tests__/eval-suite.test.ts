import { describe, expect, it } from "vitest";

import { loadGolden, loadIntake } from "@/lib/eval";
import {
  chatSuite,
  extractSuite,
  suiteFor,
  triageSuite,
} from "@/lib/eval-suite";
import { loadExpected } from "@/lib/extract-eval";

describe("eval suites", () => {
  it("loads every case of each task", async () => {
    expect((await chatSuite()).cases).toHaveLength((await loadGolden()).length);
    expect((await triageSuite()).cases).toHaveLength(
      (await loadIntake()).length,
    );
    expect((await extractSuite()).cases).toHaveLength(
      (await loadExpected()).documents.length,
    );
  });

  it("keeps only the smoke cases", async () => {
    for (const suite of [
      await chatSuite({ smoke: true }),
      await triageSuite({ smoke: true }),
      await extractSuite({ smoke: true }),
    ]) {
      expect(suite.cases.length).toBeGreaterThan(0);
      expect(suite.cases.every((c) => c.smoke)).toBe(true);
    }
  });

  it("picks a suite by task", async () => {
    expect((await suiteFor("triage", {})).task).toBe("triage");
    expect((await suiteFor("chat", { smoke: true })).task).toBe("chat");
    expect((await suiteFor("extract", {})).task).toBe("extract");
  });
});
