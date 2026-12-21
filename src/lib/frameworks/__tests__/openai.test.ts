import { InputGuardrailTripwireTriggered } from "@openai/agents";
import { describe, expect, it } from "vitest";

import {
  REMIT,
  remitGuardrail,
  researchAgents,
  runOpenAI,
} from "@/lib/frameworks/openai";
import { mockAgentModel } from "@/test/mock-model";

const trips = (input: string) =>
  remitGuardrail.execute({
    input,
  } as Parameters<typeof remitGuardrail.execute>[0]);

const names = (agent: { tools: { name: string }[] }) =>
  agent.tools.map((t) => t.name);

describe("the remit guardrail", () => {
  it("refuses a topic outside the remit with no model call", async () => {
    const model = mockAgentModel({ say: "Paris." });

    await expect(
      runOpenAI({ topic: "What is the capital of France?", model }),
    ).rejects.toThrow(InputGuardrailTripwireTriggered);
    expect(model.doGenerateCalls).toEqual([]);
  });

  it("lets a topic in the remit through", async () => {
    expect(
      await trips("How do refunds work for a damaged order?"),
    ).toMatchObject({ tripwireTriggered: false });
  });

  it("matches whole words, case ignored", async () => {
    expect(await trips("Is the vpn down?")).toMatchObject({
      tripwireTriggered: false,
    });
    expect(await trips("How much Time  Off is left?")).toMatchObject({
      tripwireTriggered: false,
    });
    expect(await trips("Who reorders the borders?")).toMatchObject({
      tripwireTriggered: true,
    });
  });

  it("has 20 subjects", () => {
    expect(new Set(REMIT).size).toBe(20);
  });
});

describe("the research agents", () => {
  it("hands off from the Researcher to the Writer", () => {
    const { researcher, writer } = researchAgents(mockAgentModel());

    expect(researcher.handoffs).toContain(writer);
    expect(names(researcher)).toEqual([
      "web_search",
      "read_url",
      "save_finding",
    ]);
    expect(names(writer)).toEqual(["write_report"]);
  });

  it("returns the report, findings, tool calls and tokens of a run", async () => {
    const finding = { text: "Refunds take 5 days.", source: "knowledge://x" };
    const model = mockAgentModel(
      { calls: [{ tool: "save_finding", input: finding }] },
      { calls: [{ tool: "transfer_to_Writer", input: {} }] },
      { calls: [{ tool: "write_report", input: { report: "Five days." } }] },
      { say: "Done." },
    );

    const result = await runOpenAI({
      topic: "How long does a refund take?",
      model,
    });

    expect(result).toMatchObject({
      framework: "openai",
      topic: "How long does a refund take?",
      report: "Five days.",
      findings: [finding],
      toolCalls: 2,
      usage: { inputTokens: 40, outputTokens: 20 },
    });
    expect(result.dollars).toBeGreaterThan(0);
  });
});
