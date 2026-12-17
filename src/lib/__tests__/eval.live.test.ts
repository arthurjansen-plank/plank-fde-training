import { describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ io: async () => {} }));

import { answer, CASE_KINDS, judge, loadGolden } from "@/lib/eval";
import { SYSTEM_PROMPT } from "@/lib/system-prompt";
import { chatModel } from "@/lib/web-chat";

// One golden case of each kind on the real API, with the prompt in the code:
// run with npm run test:live, never npm test. npm run eval scores all 12.

describe("the golden cases on the real model", () => {
  it.each(CASE_KINDS)("scores 0.7 or more: %s", async (kind) => {
    const golden = (await loadGolden()).find((c) => c.kind === kind)!;
    const model = chatModel("small");
    const reply = await answer(golden.question, {
      system: SYSTEM_PROMPT,
      model,
    });
    const { score, reason } = await judge(golden, reply, model);
    console.info(`${golden.id}: ${score}. ${reason}`);
    expect(score, reason).toBeGreaterThanOrEqual(0.7);
  });
});
