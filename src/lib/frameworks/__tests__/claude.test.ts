import type {
  HookInput,
  SDKResultMessage,
} from "@anthropic-ai/claude-agent-sdk";
import { afterEach, describe, expect, it, vi } from "vitest";

import { claudeResearchOptions, claudeResult } from "@/lib/frameworks/claude";
import { RESEARCH_INSTRUCTIONS } from "@/lib/frameworks/researcher";
import { newNotebook } from "@/lib/frameworks/tools";

const model = "claude-haiku-5-5";

const optionsWith = (counter = { calls: 0 }) =>
  claudeResearchOptions({ notebook: newNotebook(), counter, model });

afterEach(() => vi.restoreAllMocks());

describe("claudeResearchOptions", () => {
  it("offers only the 4 research tools, with no permission prompts", () => {
    const options = optionsWith();

    expect(options.tools).toEqual([]);
    expect(options.allowedTools).toEqual([
      "mcp__research__web_search",
      "mcp__research__read_url",
      "mcp__research__save_finding",
      "mcp__research__write_report",
    ]);
    expect(Object.keys(options.mcpServers ?? {})).toEqual(["research"]);
    expect(options.permissionMode).toBe("bypassPermissions");
    expect(options.allowDangerouslySkipPermissions).toBe(true);
    // Nothing from this machine's settings may join the run: every tool it
    // offered would run without a prompt.
    expect(options.settingSources).toEqual([]);
    expect(options.strictMcpConfig).toBe(true);
    expect(options.maxTurns).toBe(20);
    expect(options.systemPrompt).toBe(RESEARCH_INSTRUCTIONS);
    expect(options.model).toBe(model);
  });

  it("counts every tool call in the PreToolUse hook", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const counter = { calls: 0 };
    const hook = optionsWith(counter).hooks!.PreToolUse![0].hooks[0];
    const call = (hook_event_name: "PreToolUse" | "PostToolUse") =>
      hook(
        {
          hook_event_name,
          tool_name: "mcp__research__web_search",
          tool_input: { query: "refunds" },
        } as HookInput,
        undefined,
        { signal: new AbortController().signal },
      );

    await call("PreToolUse");
    await call("PreToolUse");
    await call("PreToolUse");
    await call("PostToolUse");

    expect(counter.calls).toBe(3);
    expect(log).toHaveBeenCalledTimes(3);
  });
});

describe("claudeResult", () => {
  const message = {
    type: "result",
    usage: {
      input_tokens: 100,
      cache_creation_input_tokens: 20,
      cache_read_input_tokens: 3,
      output_tokens: 50,
    },
    total_cost_usd: 0.0123,
  } as SDKResultMessage;

  it("builds its result from the result message", () => {
    const notebook = newNotebook();
    notebook.report = "The report.";
    notebook.findings.push({ text: "A fact.", source: "knowledge://faq/a" });

    const result = claudeResult({
      message,
      topic: "Refunds",
      model,
      notebook,
      counter: { calls: 4 },
      start: 1_000,
      end: 3_500,
    });

    expect(result).toEqual({
      framework: "claude",
      topic: "Refunds",
      report: "The report.",
      findings: notebook.findings,
      toolCalls: 4,
      usage: { inputTokens: 123, outputTokens: 50 },
      dollars: 0.0123,
      ms: 2_500,
    });
  });

  it("gives an empty report when the run wrote none", () => {
    const result = claudeResult({
      message,
      topic: "Refunds",
      model,
      notebook: newNotebook(),
      counter: { calls: 0 },
      start: 0,
      end: 1,
    });

    expect(result.report).toBe("");
  });
});
