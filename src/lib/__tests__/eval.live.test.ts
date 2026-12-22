import { describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ io: async () => {} }));

import { answer, CASE_KINDS, judge, loadGolden } from "@/lib/eval";
import { SYSTEM_PROMPT } from "@/lib/system-prompt";
import { modelFor } from "@/lib/routing";

// One golden case of each kind on the real API, with the prompt in the code:
// run with npm run test:live, never npm test. npm run eval scores all 12.

const CASES = await loadGolden();
// Only the kinds that have a case: action and safety have none yet.
const KINDS = CASE_KINDS.filter((k) => CASES.some((c) => c.kind === k));

describe("the golden cases on the real model", () => {
  it.each(KINDS)("scores 0.7 or more: %s", async (kind) => {
    const golden = CASES.find((c) => c.kind === kind)!;
    const model = modelFor("judge");
    const reply = await answer(golden.question, {
      system: SYSTEM_PROMPT,
      model,
    });
    const { score, reason } = await judge(golden, reply, model);
    console.info(`${golden.id}: ${score}. ${reason}`);
    expect(score, reason).toBeGreaterThanOrEqual(0.7);
  });
});
