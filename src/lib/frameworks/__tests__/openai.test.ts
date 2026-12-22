import { InputGuardrailTripwireTriggered } from "@openai/agents";
import { describe, expect, it } from "vitest";

import {
  MAX_OUTPUT_TOKENS,
  REMIT,
  remitGuardrail,
  researchAgents,
  runOpenAI,
  withoutReasoning,
} from "@/lib/frameworks/openai";
import { loadTopics } from "@/lib/frameworks/topics";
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

  it("lets every comparison topic through", async () => {
    for (const { id, question } of await loadTopics()) {
      expect(await trips(question), id).toMatchObject({
        tripwireTriggered: false,
      });
    }
  });

  it("has 20 subjects", () => {
    expect(new Set(REMIT).size).toBe(20);
  });
});

describe("the research agents", () => {
  it("hands off from the Researcher to the Writer", () => {
    const { researcher, writer } = researchAgents(mockAgentModel());

    expect(
      researcher.handoffs.map((h) => ("agent" in h ? h.agent : h)),
    ).toEqual([writer]);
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

describe("the agents' token cap", () => {
  it("caps each call of both agents", () => {
    const { researcher, writer } = researchAgents(mockAgentModel());
    expect(researcher.modelSettings.maxTokens).toBe(MAX_OUTPUT_TOKENS);
    expect(writer.modelSettings.maxTokens).toBe(MAX_OUTPUT_TOKENS);
  });
});

describe("the handoff to the Writer", () => {
  // Claude refuses a thinking block replayed under another system prompt and
  // other tools, which the Writer has: the live run failed on it.
  it("drops the Researcher's thinking blocks and keeps the rest", () => {
    const reasoning = { type: "reasoning", content: [] };
    const message = { type: "message", role: "user", content: "refunds" };
    const item = (type: string) => ({ type, rawItem: {} });
    const filtered = withoutReasoning({
      inputHistory: [message, reasoning] as never,
      preHandoffItems: [
        item("reasoning_item"),
        item("tool_call_item"),
      ] as never,
      newItems: [item("message_output_item"), item("reasoning_item")] as never,
    });

    expect(filtered.inputHistory).toEqual([message]);
    expect(filtered.preHandoffItems.map((i) => i.type)).toEqual([
      "tool_call_item",
    ]);
    expect(filtered.newItems.map((i) => i.type)).toEqual([
      "message_output_item",
    ]);
  });

  it("keeps a plain-text history as it is", () => {
    expect(
      withoutReasoning({
        inputHistory: "refunds",
        preHandoffItems: [],
        newItems: [],
      }).inputHistory,
    ).toBe("refunds");
  });
});
