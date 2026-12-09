import { describe, expect, it } from "vitest";

import { anthropic } from "@/lib/providers";
import { research } from "@/lib/research";

// The research chain on the real API, with the small model in both roles to
// keep it cheap. Run with npm run test:live, never npm test.

describe("research() on the real API", () => {
  it("answers the refund limit from the refunds policy, and cites it", async () => {
    const steps: string[] = [];
    let dollars = 0;
    const provider = anthropic();
    const answer = await research(
      "How much can a support agent refund without approval?",
      provider,
      {
        step: (m) => steps.push(m),
        text: () => {},
        spend: (model, usage) => {
          const price = provider.models.find((m) => m.id === model)!;
          dollars +=
            (usage.inputTokens * price.inputPerMillion +
              usage.outputTokens * price.outputPerMillion) /
            1_000_000;
        },
      },
      {
        models: { small: "claude-haiku-5-5", large: "claude-haiku-5-5" },
        braveSearchKey: "",
      },
    );
    console.info(`${steps.join("\n")}\n${answer}\n($${dollars.toFixed(6)})`);

    expect(steps).toContain("Reading policy refunds…");
    expect(answer).toMatch(/200/);
    expect(answer).toMatch(/\[1\]/);
    expect(answer).toContain("/policies/refunds");
    expect(dollars).toBeLessThan(0.01);
  });
});
