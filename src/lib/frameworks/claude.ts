import {
  createSdkMcpServer,
  type HookCallback,
  type Options,
  query,
  type SDKResultMessage,
} from "@anthropic-ai/claude-agent-sdk";

import { sdkToolFrom } from "@/lib/explainer";
import {
  MAX_STEPS,
  RESEARCH_INSTRUCTIONS,
  type ResearchResult,
  toResult,
} from "@/lib/frameworks/researcher";
import {
  newNotebook,
  type Notebook,
  researchTools,
} from "@/lib/frameworks/tools";

// The research agent on the Claude Agent SDK, the loop Claude Code runs on:
// the SDK calls the model and the tools, and a hook counts the calls.

const SERVER = "research";

export type ToolCounter = { calls: number };

// PreToolUse on every tool: logs the call to stderr and counts it.
function countCalls(counter: ToolCounter): HookCallback {
  return async (input) => {
    if (input.hook_event_name !== "PreToolUse") return {};
    counter.calls += 1;
    console.error(`claude ⚙ ${input.tool_name}`);
    return {};
  };
}

// Only the 4 research tools: no built-in tool, and no settings or MCP server
// of this machine, since whatever is offered runs without a prompt.
export function claudeResearchOptions({
  notebook,
  counter,
  model,
}: {
  notebook: Notebook;
  counter: ToolCounter;
  model: string;
}): Options {
  const tools = researchTools(notebook);
  return {
    model,
    systemPrompt: RESEARCH_INSTRUCTIONS,
    mcpServers: {
      [SERVER]: createSdkMcpServer({
        name: SERVER,
        version: "1.0.0",
        tools: tools.map(sdkToolFrom),
      }),
    },
    tools: [],
    allowedTools: tools.map((tool) => `mcp__${SERVER}__${tool.name}`),
    permissionMode: "bypassPermissions",
    // The SDK requires this beside bypassPermissions.
    allowDangerouslySkipPermissions: true,
    settingSources: [],
    strictMcpConfig: true,
    persistSession: false,
    maxTurns: MAX_STEPS,
    hooks: { PreToolUse: [{ hooks: [countCalls(counter)] }] },
  };
}

// The SDK's result message and the run's notebook as a ResearchResult. The
// dollars are the SDK's own figure, which prices cached tokens at their rates.
export function claudeResult({
  message,
  topic,
  model,
  notebook,
  counter,
  start,
  end,
}: {
  message: SDKResultMessage;
  topic: string;
  model: string;
  notebook: Notebook;
  counter: ToolCounter;
  start: number;
  end: number;
}): ResearchResult {
  const { usage } = message;
  const result = toResult({
    framework: "claude",
    model,
    topic,
    report: notebook.report ?? "",
    findings: notebook.findings,
    toolCalls: counter.calls,
    usage: {
      inputTokens:
        usage.input_tokens +
        (usage.cache_creation_input_tokens ?? 0) +
        (usage.cache_read_input_tokens ?? 0),
      outputTokens: usage.output_tokens,
    },
    start,
    end,
  });
  return { ...result, dollars: message.total_cost_usd };
}

// Researches one topic. A run that hit a limit still returns what it saved.
export async function runClaude({
  topic,
  model,
}: {
  topic: string;
  model: string;
}): Promise<ResearchResult> {
  const notebook = newNotebook();
  const counter = { calls: 0 };
  const start = Date.now();
  const options = claudeResearchOptions({ notebook, counter, model });
  for await (const message of query({ prompt: topic, options })) {
    if (message.type !== "result") continue;
    return claudeResult({
      message,
      topic,
      model,
      notebook,
      counter,
      start,
      end: Date.now(),
    });
  }
  throw new Error("The Claude Agent SDK ended without a result.");
}
