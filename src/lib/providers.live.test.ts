import { describe, expect, it } from "vitest";

import { config } from "@/lib/config";
import { anthropic } from "@/lib/providers";

// Calls the real Anthropic API: run with npm run test:live, never npm test.
// What fake streams can't catch: a renamed model, a changed request shape,
// a key that stopped working, usage that no longer arrives.

const MODEL = "claude-haiku-5-5";

describe("anthropic() on the real API", () => {
  it("needs ANTHROPIC_API_KEY in .env.local", () => {
    expect(
      config.ai.anthropicKey,
      "Set ANTHROPIC_API_KEY in .env.local to run the live tests.",
    ).toBeTruthy();
  });

  it(`asks ${MODEL} the sky's color: blue, with usage, under $0.01`, async () => {
    const provider = anthropic();
    const model = provider.models.find((m) => m.id === MODEL);
    expect(model, `${MODEL} is in the model list`).toBeDefined();

    const pieces: string[] = [];
    const usage = await provider.stream(
      {
        model: MODEL,
        system: "Answer in one word.",
        messages: [
          { role: "user", content: "What color is a clear daytime sky?" },
        ],
        maxTokens: 1000,
        effort: "low",
      },
      (text) => pieces.push(text),
    );

    expect(pieces.join("").toLowerCase()).toContain("blue");
    expect(usage.inputTokens).toBeGreaterThan(0);
    expect(usage.outputTokens).toBeGreaterThan(0);

    const dollars =
      (usage.inputTokens * model!.inputPerMillion +
        usage.outputTokens * model!.outputPerMillion) /
      1_000_000;
    expect(dollars).toBeLessThan(0.01);
  });

  it("answers a wrong key with an authentication error, free", async () => {
    const provider = anthropic({ apiKey: "sk-ant-api03-not-a-real-key" });
    await expect(
      provider.stream(
        {
          model: MODEL,
          system: "Answer in one word.",
          messages: [{ role: "user", content: "Hi" }],
          maxTokens: 10,
        },
        () => {},
      ),
    ).rejects.toThrow(/401|authentication|invalid x-api-key/i);
  });
});
