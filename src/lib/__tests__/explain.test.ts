import type {
  HookCallbackMatcher,
  HookInput,
  Options,
  SDKMessage,
} from "@anthropic-ai/claude-agent-sdk";
import { describe, expect, it } from "vitest";

import {
  explain,
  formatTrace,
  parseVerdict,
  type RunPipeline,
  type TraceEvent,
} from "@/lib/explainer";

// explain() end to end against a scripted run: a generator that plays the
// SDK's part. It runs the real hooks from the options for each handoff (so
// foreground, guardrail and the trace are exercised), then yields the
// orchestrator's words and the result message.

type Handoff = { agent: string; answer: string };

const BASE = { session_id: "s1", transcript_path: "/t.jsonl", cwd: "/" };

async function runHooks(
  matchers: HookCallbackMatcher[] | undefined,
  input: HookInput,
) {
  const outputs = [];
  for (const m of matchers ?? []) {
    if (m.matcher && m.matcher !== (input as { tool_name: string }).tool_name)
      continue;
    for (const hook of m.hooks) {
      outputs.push(
        await hook(input, "t", { signal: new AbortController().signal }),
      );
    }
  }
  return outputs;
}

// What the scripted run saw: each handoff's input after the hooks, and each
// guardrail decision.
type Seen = { inputs: unknown[]; blocked: string[]; options?: Options };

function scriptedRun(
  handoffs: Handoff[],
  result: Partial<SDKMessage> & { subtype: string },
  seen: Seen = { inputs: [], blocked: [] },
): RunPipeline {
  return async function* ({ options }) {
    seen.options = options;
    for (const { agent, answer } of handoffs) {
      const toolInput = {
        description: `Run the ${agent}`,
        prompt: "…",
        subagent_type: agent,
      };
      const preOut = await runHooks(options.hooks?.PreToolUse, {
        ...BASE,
        hook_event_name: "PreToolUse",
        tool_name: "Agent",
        tool_input: toolInput,
        tool_use_id: agent,
      });
      for (const out of preOut) {
        if ("hookSpecificOutput" in out && out.hookSpecificOutput) {
          seen.inputs.push(
            (out.hookSpecificOutput as { updatedInput?: unknown }).updatedInput,
          );
        }
      }
      const postOut = await runHooks(options.hooks?.PostToolUse, {
        ...BASE,
        hook_event_name: "PostToolUse",
        tool_name: "Agent",
        tool_input: toolInput,
        tool_response: {
          status: "completed",
          content: [{ type: "text", text: answer }],
        },
        tool_use_id: agent,
      });
      for (const out of postOut) {
        if ("decision" in out && out.decision === "block") {
          seen.blocked.push(String(out.reason));
        }
      }
    }
    yield {
      type: "assistant",
      parent_tool_use_id: null,
      message: { content: [{ type: "text", text: "All agents are done." }] },
    } as unknown as SDKMessage;
    yield {
      type: "result",
      total_cost_usd: 0.031,
      num_turns: 7,
      errors: [],
      ...result,
    } as unknown as SDKMessage;
  };
}

const FACTS =
  "- Support agents can refund up to US$200 per order without approval. [refunds]";
const DRAFT =
  "Hello, your refund was capped at US$200, the most support can refund per order without a team lead's approval. Fieldstone Supply Support";
const QUESTION = "Why was my refund only $200 when I paid $250?";

describe("explain", () => {
  it("returns the approved reply, the trace, the cost and the turns", async () => {
    const seen: Seen = { inputs: [], blocked: [] };
    const traced: TraceEvent[] = [];
    const words: string[] = [];
    const result = await explain(
      QUESTION,
      { trace: (e) => traced.push(e), text: (t) => words.push(t) },
      scriptedRun(
        [
          { agent: "researcher", answer: FACTS },
          { agent: "writer", answer: DRAFT },
          {
            agent: "editor",
            answer: "REVISE\n1. Say who can approve the remaining US$50.",
          },
          { agent: "writer", answer: DRAFT },
          { agent: "editor", answer: "APPROVED" },
        ],
        { subtype: "success", result: `APPROVED\n\n${DRAFT}` },
        seen,
      ),
    );

    expect(result).toMatchObject({
      approved: true,
      reply: DRAFT,
      cost: 0.031,
      turns: 7,
    });
    expect(result.error).toBeUndefined();
    // Every handoff, in order, traced as it happened.
    const handoffs = result.trace
      .filter((e) => e.kind === "handoff")
      .map((e) => e.target);
    expect(handoffs).toEqual([
      "researcher",
      "writer",
      "editor",
      "writer",
      "editor",
    ]);
    expect(traced).toEqual(result.trace);
    expect(words).toEqual(["All agents are done."]);
    // foreground ran on each handoff; the guardrail let every answer through.
    expect(seen.inputs).toHaveLength(5);
    expect(
      seen.inputs.every(
        (i) =>
          (i as { run_in_background: boolean }).run_in_background === false,
      ),
    ).toBe(true);
    expect(seen.blocked).toEqual([]);
  });

  it("returns the draft and the remaining edits when the editor never approves", async () => {
    const seen: Seen = { inputs: [], blocked: [] };
    const result = await explain(
      QUESTION,
      {},
      scriptedRun(
        [
          {
            agent: "researcher",
            answer: "- Refunds over US$200 need a team lead. (refunds policy)",
          },
          { agent: "researcher", answer: FACTS },
          { agent: "writer", answer: DRAFT },
          {
            agent: "editor",
            answer: "REVISE\n1. Remove the promise of a callback.",
          },
        ],
        {
          subtype: "success",
          result: `NOT APPROVED\n\n${DRAFT}\n\nRemaining edits:\n1. Remove the promise of a callback.`,
        },
        seen,
      ),
      "claude-haiku-5-5",
    );

    expect(result.approved).toBe(false);
    expect(result.reply).toBe(
      `${DRAFT}\n\nRemaining edits:\n1. Remove the promise of a callback.`,
    );
    // The first researcher answer had no [source]: the guardrail blocked it.
    expect(seen.blocked).toHaveLength(1);
    expect(seen.blocked[0]).toMatch(/without a \[source\]/);
    // The model override reached every agent.
    expect(
      Object.values(seen.options?.agents ?? {}).map((a) => a.model),
    ).toEqual(["claude-haiku-5-5", "claude-haiku-5-5", "claude-haiku-5-5"]);
  });

  it("reports an error with the trace and cost so far, and no reply", async () => {
    const result = await explain(
      QUESTION,
      {},
      scriptedRun([{ agent: "researcher", answer: FACTS }], {
        subtype: "error_max_turns",
        errors: ["Reached the maximum number of turns (20)"],
      }),
    );
    expect(result).toMatchObject({
      approved: false,
      reply: "",
      cost: 0.031,
      turns: 7,
    });
    expect(result.error).toBe(
      "The pipeline stopped (error_max_turns): Reached the maximum number of turns (20).",
    );
    expect(result.trace.map((e) => e.kind)).toEqual(["handoff", "returned"]);
  });

  it("fails when the run ends without a result", async () => {
    const empty: RunPipeline = async function* () {};
    await expect(explain(QUESTION, {}, empty)).rejects.toThrow(
      /without a result/,
    );
  });
});

describe("parseVerdict", () => {
  it("approves only APPROVED alone on the first line, followed by a reply", () => {
    expect(parseVerdict("APPROVED")).toEqual({
      approved: false,
      reply: "APPROVED",
    });
    expect(parseVerdict("APPROVED, with small changes\n\nHi.")).toMatchObject({
      approved: false,
    });
    expect(parseVerdict("APPROVED.\n\nHi.")).toEqual({
      approved: true,
      reply: "Hi.",
    });
  });

  it("reads APPROVED, NOT APPROVED, and treats anything else as not approved", () => {
    expect(parseVerdict("APPROVED\n\nHi.")).toEqual({
      approved: true,
      reply: "Hi.",
    });
    expect(parseVerdict("NOT APPROVED\n\nDraft.")).toEqual({
      approved: false,
      reply: "Draft.",
    });
    expect(parseVerdict("Here is a reply.")).toEqual({
      approved: false,
      reply: "Here is a reply.",
    });
  });
});

describe("formatTrace", () => {
  it("shows the time, the agent and what it did", () => {
    expect(
      formatTrace({
        ms: 5_800,
        agent: "orchestrator",
        kind: "handoff",
        target: "researcher",
      }),
    ).toBe("  5.8s  orchestrator → researcher");
    expect(
      formatTrace({
        ms: 6_900,
        agent: "researcher",
        kind: "tool",
        target: "mcp__knowledge__search_knowledge_base",
      }),
    ).toBe("  6.9s  researcher   ⚙ search_knowledge_base");
  });
});
