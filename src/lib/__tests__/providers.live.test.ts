import { describe, expect, it } from "vitest";

import { config } from "@/lib/config";
import {
  anthropic,
  openai,
  type Provider,
  signInToken,
  type ToolCall,
} from "@/lib/providers";
import { calculator } from "@/lib/tools";

// Calls the real Anthropic API: run with npm run test:live, never npm test.
// What fake streams can't catch: a renamed model, a changed request shape,
// a key that stopped working, usage that no longer arrives.

const MODEL = "claude-haiku-5-5";

describe("anthropic() on the real API", () => {
  it("has a credential: ANTHROPIC_API_KEY, or the ant auth login sign-in", async () => {
    if (config.ai.anthropicKey && config.ai.anthropicAuth === "key") return;
    // No key (or ANTHROPIC_AUTH=login): the SDK uses the browser sign-in.
    await expect(
      signInToken()(),
      "Set ANTHROPIC_API_KEY in .env.local, or run ant auth login.",
    ).resolves.toBeTruthy();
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
      { text: (text) => pieces.push(text) },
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
        { text: () => {} },
      ),
    ).rejects.toThrow(/401|authentication|invalid x-api-key/i);
  });
});

// Both providers must answer through the calculator, not from memory.
async function multiply(provider: Provider, model: string) {
  const calls: ToolCall[] = [];
  let text = "";
  const usage = await provider.stream(
    {
      model,
      system: "Use the calculator for any arithmetic. Answer with the number.",
      messages: [{ role: "user", content: "What is 1234 * 5678?" }],
      maxTokens: 2000,
      effort: "low",
      tools: [calculator],
    },
    { text: (delta) => (text += delta), tool: (call) => calls.push(call) },
  );
  // Shown in the test output, so `npm run test:live` shows the call.
  console.info(
    `${provider.name}/${model}:`,
    calls.map((c) => `${c.name} ${JSON.stringify(c.input)} → ${c.result}`),
    `| answer: ${text.trim()}`,
  );
  return { calls, text, usage };
}

describe("the tool loop on the real API", () => {
  it(`${MODEL} multiplies through the calculator`, async () => {
    const { calls, text, usage } = await multiply(anthropic(), MODEL);
    expect(calls.map((c) => c.name)).toContain("calculator");
    expect(calls.find((c) => c.name === "calculator")?.result).toContain(
      "7006652",
    );
    expect(text.replace(/[,\s]/g, "")).toContain("7006652");
    expect(usage.inputTokens).toBeGreaterThan(0);
  });

  it.skipIf(!config.ai.openaiKey)(
    "gpt-5.4-nano multiplies through the calculator (needs OPENAI_API_KEY)",
    async () => {
      const { calls, text } = await multiply(openai(), "gpt-5.4-nano");
      expect(calls.map((c) => c.name)).toContain("calculator");
      expect(text.replace(/[,\s]/g, "")).toContain("7006652");
    },
  );
});
