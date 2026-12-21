import type { HookInput } from "@anthropic-ai/claude-agent-sdk";
import { describe, expect, it } from "vitest";

import {
  AGENTS,
  editorProblem,
  EDITOR_PROMPT,
  explainerOptions,
  foreground,
  guardrail,
  KNOWLEDGE_SERVER,
  MODELS,
  ORCHESTRATOR_PROMPT,
  recorder,
  RESEARCHER_PROMPT,
  sdkToolFrom,
  type TraceEvent,
  unsourcedFacts,
} from "@/lib/explainer";
import { customerSections, knowledgeTools } from "@/lib/knowledge-tools";

// The hooks are plain functions: these tests call them with the input the
// SDK would send, so no model or Claude Code process is needed.

const BASE = {
  session_id: "s1",
  transcript_path: "/tmp/t.jsonl",
  cwd: "/tmp",
};
const signal = { signal: new AbortController().signal };

function pre(tool: string, input: unknown, agentType?: string): HookInput {
  return {
    ...BASE,
    ...(agentType ? { agent_type: agentType, agent_id: "a1" } : {}),
    hook_event_name: "PreToolUse",
    tool_name: tool,
    tool_input: input,
    tool_use_id: "t1",
  };
}

function post(
  tool: string,
  input: unknown,
  response: unknown,
  agentType?: string,
): HookInput {
  return {
    ...BASE,
    ...(agentType ? { agent_type: agentType, agent_id: "a1" } : {}),
    hook_event_name: "PostToolUse",
    tool_name: tool,
    tool_input: input,
    tool_response: response,
    tool_use_id: "t1",
  };
}

// What the Agent tool returns: the subagent's text in content parts.
const answer = (text: string) => ({
  status: "completed",
  content: [{ type: "text", text }],
});

const call = (agent: string) => ({
  description: `Run the ${agent}`,
  prompt: "Why was my refund only $200?",
  subagent_type: agent,
});

describe("foreground", () => {
  it("sets run_in_background: false on an Agent call, keeping the rest", async () => {
    const out = await foreground(
      pre("Agent", { ...call("writer"), run_in_background: true }),
      "t1",
      signal,
    );
    expect(out).toEqual({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        updatedInput: { ...call("writer"), run_in_background: false },
      },
    });
  });

  it("leaves every other tool alone", async () => {
    expect(
      await foreground(
        pre("mcp__knowledge__cat", { path: "policies/refunds" }),
        "t1",
        signal,
      ),
    ).toEqual({});
  });
});

describe("guardrail", () => {
  it("blocks a researcher answer with an unsourced fact, naming it", async () => {
    const out = await guardrail(
      post(
        "Agent",
        call("researcher"),
        answer(
          "- Support agents can refund up to US$200 per order. [refunds]\n- Larger refunds take a week.",
        ),
      ),
      "t1",
      signal,
    );
    expect(out).toMatchObject({ decision: "block" });
    expect("reason" in out && out.reason).toMatch(
      /1 fact\(s\) without a \[source\]: "- Larger refunds take a week\."/,
    );
  });

  it("lets a researcher answer through when every fact has a source", async () => {
    const out = await guardrail(
      post(
        "Agent",
        call("researcher"),
        answer(
          "- Support agents can refund up to US$200 per order. [refunds]\n- Team leads approve US$200.01 to US$1,000 [refunds].\n- No policy covers shipping times. [none]",
        ),
      ),
      "t1",
      signal,
    );
    expect(out).toEqual({});
  });

  it("blocks an editor's REVISE with no numbered edits", async () => {
    const out = await guardrail(
      post(
        "Agent",
        call("editor"),
        answer("REVISE\nThe tone could be warmer."),
      ),
      "t1",
      signal,
    );
    expect(out).toMatchObject({ decision: "block" });
    expect("reason" in out && out.reason).toMatch(/without numbered edits/);
  });

  it("lets an editor's APPROVED or numbered REVISE through", async () => {
    for (const text of [
      "APPROVED",
      "REVISE\n1. Say US$200, not $250.\n2. Drop the promise of a callback.",
    ]) {
      expect(
        await guardrail(
          post("Agent", call("editor"), answer(text)),
          "t1",
          signal,
        ),
      ).toEqual({});
    }
  });

  it("blocks an editor answer that is neither", async () => {
    const out = await guardrail(
      post("Agent", call("editor"), answer("Looks good to me!")),
      "t1",
      signal,
    );
    expect(out).toMatchObject({ decision: "block" });
  });

  it("leaves the writer and other tools alone", async () => {
    expect(
      await guardrail(
        post("Agent", call("writer"), answer("Hi! Here is why…")),
        "t1",
        signal,
      ),
    ).toEqual({});
    expect(
      await guardrail(post("mcp__knowledge__cat", {}, "text"), "t1", signal),
    ).toEqual({});
  });
});

describe("the guardrail checks", () => {
  it("finds fact lines without a [source], in any list style", () => {
    expect(
      unsourcedFacts(
        "Facts:\n- One. [refunds]\n* Two.\n1. Three [travel]\n2) Four\n## Limits\n",
      ),
    ).toEqual(["* Two.", "2) Four"]);
  });

  it("counts a fact written as a plain sentence, not only list items", () => {
    expect(
      unsourcedFacts(
        "Support agents refund up to US$200 per order.\nTeam leads approve more. [refunds]",
      ),
    ).toEqual(["Support agents refund up to US$200 per order."]);
  });

  it("ignores separators and empty bullets", () => {
    expect(
      unsourcedFacts("- Refunds take 5 days [policies/refunds#x]\n---\n***\n-"),
    ).toEqual([]);
    expect(unsourcedFacts("Refunds take 5 days")).toEqual([
      "Refunds take 5 days",
    ]);
  });

  it("accepts APPROVED alone, or REVISE with numbered edits", () => {
    expect(editorProblem(" APPROVED \n")).toBeUndefined();
    expect(editorProblem("REVISE\n1. Fix the amount.")).toBeUndefined();
    expect(editorProblem("REVISE: fix the amount")).toMatch(/numbered/);
    expect(editorProblem("APPROVED, but shorten it")).toMatch(/APPROVED alone/);
  });
});

describe("recorder", () => {
  it("traces handoffs, returns and tool calls with their agent and time", async () => {
    const events: TraceEvent[] = [];
    const record = recorder((e) => events.push(e), Date.now() - 1_000);
    await record(pre("Agent", call("researcher")), "t1", signal);
    await record(
      pre("mcp__knowledge__find", { query: "refund" }, "researcher"),
      "t2",
      signal,
    );
    await record(
      post("mcp__knowledge__find", {}, "…", "researcher"),
      "t2",
      signal,
    );
    await record(
      post("Agent", call("researcher"), answer("- x [refunds]")),
      "t1",
      signal,
    );

    expect(
      events.map(({ agent, kind, target }) => [agent, kind, target]),
    ).toEqual([
      ["orchestrator", "handoff", "researcher"],
      ["researcher", "tool", "mcp__knowledge__find"],
      ["researcher", "result", "mcp__knowledge__find"],
      ["orchestrator", "returned", "researcher"],
    ]);
    expect(events[0].ms).toBeGreaterThanOrEqual(1_000);
  });
});

describe("the agents", () => {
  it("runs the researcher on Haiku with the knowledge tools, the writer and editor on Sonnet with none", () => {
    expect(AGENTS.researcher).toMatchObject({
      model: MODELS.researcher,
      tools: ["find", "ls", "cat", "grep"].map(
        (name) => `mcp__${KNOWLEDGE_SERVER}__${name}`,
      ),
    });
    expect(MODELS).toMatchObject({
      researcher: "claude-haiku-5-5",
      writer: "claude-sonnet-5-5",
      editor: "claude-sonnet-5-5",
    });
    expect(AGENTS.writer.tools).toEqual([]);
    expect(AGENTS.editor.tools).toEqual([]);
  });

  it("asks for sources, the editor's two answers and at most 2 revisions", () => {
    expect(RESEARCHER_PROMPT).toMatch(/source in brackets/);
    expect(EDITOR_PROMPT).toMatch(/single word APPROVED/);
    expect(EDITOR_PROMPT).toMatch(/numbered edits/);
    expect(ORCHESTRATOR_PROMPT).toMatch(/At most 2 revisions/);
    expect(ORCHESTRATOR_PROMPT).toMatch(/NOT APPROVED/);
  });

  it("wires the hooks, the knowledge server and nothing but Agent as a built-in tool", () => {
    const options = explainerOptions();
    expect(options.tools).toEqual(["Agent"]);
    expect(options.settingSources).toEqual([]);
    expect(Object.keys(options.mcpServers ?? {})).toEqual([KNOWLEDGE_SERVER]);
    expect(options.hooks?.PreToolUse?.[0]).toMatchObject({
      matcher: "Agent",
      hooks: [foreground],
    });
    expect(options.hooks?.PostToolUse?.[0]).toMatchObject({
      matcher: "Agent",
      hooks: [guardrail],
    });
    // record runs on every tool, before and after.
    expect(options.hooks?.PreToolUse?.[1].matcher).toBeUndefined();
    expect(options.hooks?.PostToolUse?.[1].matcher).toBeUndefined();
  });

  it("puts every agent on one model when asked", () => {
    const options = explainerOptions({ model: "claude-haiku-5-5" });
    expect(options.model).toBe("claude-haiku-5-5");
    expect(Object.values(options.agents ?? {}).map((a) => a.model)).toEqual([
      "claude-haiku-5-5",
      "claude-haiku-5-5",
      "claude-haiku-5-5",
    ]);
  });
});

describe("sdkToolFrom", () => {
  // The researcher's tools: the customer sections only.
  const [findTool, lsTool, catTool] = knowledgeTools({
    sections: customerSections,
  });

  it("serves a knowledge tool with the same name and fields, and its result", async () => {
    const search = sdkToolFrom(findTool);
    expect(search.name).toBe("find");
    expect(Object.keys(search.inputSchema)).toEqual(["query", "limit"]);
    // limit left out: run() fills in its default.
    const result = await search.handler({ query: "refund limit" } as never, {});
    expect(JSON.stringify(result.content)).toContain("policies/refunds#");
  });

  it("keeps the researcher to the customer sections", async () => {
    const ls = await sdkToolFrom(lsTool).handler({} as never, {});
    expect(JSON.stringify(ls.content)).toMatch(/policies\/.*faq\//);
    expect(JSON.stringify(ls.content)).not.toMatch(/manuals|people/);
  });

  it("turns a failure into an error result", async () => {
    const read = sdkToolFrom(catTool);
    const result = await read.handler(
      { path: "manuals/billing-tool" } as never,
      {},
    );
    expect(result.isError).toBe(true);
    expect(JSON.stringify(result.content)).toMatch(/Nothing at/);
  });
});
