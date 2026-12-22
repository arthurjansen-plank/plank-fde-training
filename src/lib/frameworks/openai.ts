import {
  Agent,
  handoff,
  type HandoffInputData,
  type InputGuardrail,
  run,
  setTracingDisabled,
  tool,
} from "@openai/agents";
import { aisdk } from "@openai/agents-extensions/ai-sdk";

import {
  MAX_STEPS,
  RESEARCH_INSTRUCTIONS,
  type ResearchResult,
  toResult,
} from "@/lib/frameworks/researcher";
import { newNotebook, researchTools } from "@/lib/frameworks/tools";
import { inputJsonSchema, type Tool } from "@/lib/tool";

// The research agent on the OpenAI Agents SDK: a Researcher that hands off to
// a Writer, behind a guardrail that refuses topics outside the desk's remit.

// Traces would be sent to OpenAI.
setTracingDisabled(true);

export const REMIT = [
  "order",
  "shipping",
  "refund",
  "invoice",
  "vendor",
  "return",
  "warranty",
  "payment",
  "account",
  "expense",
  "travel",
  "time off",
  "equipment",
  "laptop",
  "VPN",
  "password",
  "security",
  "purchasing",
  "policy",
  "vacation",
];

const IN_REMIT = new RegExp(
  `\\b(?:${REMIT.map((subject) => subject.replaceAll(" ", "\\s+")).join("|")})\\b`,
  "i",
);

export const remitGuardrail: InputGuardrail = {
  name: "remit",
  // Before the model, not beside it: a refused topic costs nothing.
  runInParallel: false,
  async execute({ input }) {
    const topic =
      typeof input === "string"
        ? input
        : JSON.stringify(
            input.flatMap((item) =>
              "role" in item && item.role === "user" ? [item.content] : [],
            ),
          );
    return { tripwireTriggered: !IN_REMIT.test(topic), outputInfo: null };
  },
};

type AiSdkModel = Parameters<typeof aisdk>[0];

// The most one model call may write: a report is about 2,000 tokens.
export const MAX_OUTPUT_TOKENS = 4_000;

// The history the Writer gets, without the Researcher's thinking blocks:
// Claude refuses one replayed under another system prompt and other tools.
export function withoutReasoning(data: HandoffInputData): HandoffInputData {
  return {
    ...data,
    inputHistory:
      typeof data.inputHistory === "string"
        ? data.inputHistory
        : data.inputHistory.filter((item) => item.type !== "reasoning"),
    preHandoffItems: data.preHandoffItems.filter(
      (item) => item.type !== "reasoning_item",
    ),
    newItems: data.newItems.filter((item) => item.type !== "reasoning_item"),
  };
}

// Our tool as the SDK's. The schema isn't strict: run() parses the input.
function agentTool(ours: Tool) {
  return tool({
    name: ours.name,
    description: ours.description,
    parameters: {
      ...inputJsonSchema(ours),
      additionalProperties: true,
    } as Parameters<typeof tool>[0]["parameters"] & {
      type: "object";
      properties: Record<string, never>;
      required: string[];
      additionalProperties: true;
    },
    strict: false,
    execute: (input) => ours.run(input as Record<string, unknown>),
  });
}

export function researchAgents(model: AiSdkModel, notebook = newNotebook()) {
  const wrapped = aisdk(model);
  const tools = researchTools(notebook);
  const writing = tools.filter((t) => t.name === "write_report");
  // A cap on each call: without one, a reply that runs on never sends its
  // headers, and Node gives up after 5 minutes (the vpn topic, Day 23).
  const modelSettings = { maxTokens: MAX_OUTPUT_TOKENS };

  const writer = new Agent({
    name: "Writer",
    instructions: `${RESEARCH_INSTRUCTIONS}

You are the Writer: the research is done and you have only write_report. Write the report from what the Researcher read and saved.`,
    model: wrapped,
    modelSettings,
    tools: writing.map(agentTool),
  });

  const researcher = new Agent({
    name: "Researcher",
    instructions: `${RESEARCH_INSTRUCTIONS}

You are the Researcher: you don't have write_report. When your findings are saved, hand off to the Writer.`,
    model: wrapped,
    modelSettings,
    tools: tools.filter((t) => !writing.includes(t)).map(agentTool),
    handoffs: [handoff(writer, { inputFilter: withoutReasoning })],
    inputGuardrails: [remitGuardrail],
  });

  return { researcher, writer, notebook };
}

export async function runOpenAI({
  topic,
  model,
}: {
  topic: string;
  model: AiSdkModel;
}): Promise<ResearchResult> {
  const start = Date.now();
  const { researcher, notebook } = researchAgents(model);
  const result = await run(researcher, topic, { maxTurns: MAX_STEPS });
  const { inputTokens, outputTokens, inputTokensDetails } =
    result.runContext.usage;
  const cached = (key: string) =>
    inputTokensDetails.reduce(
      (sum, details) => sum + Number(details[key] ?? 0),
      0,
    );

  // With the cached tokens, which costOf prices at their own rate.
  const usage = {
    inputTokens,
    outputTokens,
    inputTokenDetails: {
      cacheReadTokens: cached("cached_tokens"),
      cacheWriteTokens: cached("cache_write_tokens"),
    },
  };

  return toResult({
    framework: "openai",
    topic,
    report: notebook.report ?? result.finalOutput ?? "",
    findings: notebook.findings,
    toolCalls: result.newItems.filter((item) => item.type === "tool_call_item")
      .length,
    usage,
    model: model.modelId,
    start,
    end: Date.now(),
  });
}
