import { MemorySaver } from "@langchain/langgraph";
import { PostgresSaver } from "@langchain/langgraph-checkpoint-postgres";
import { describe, expect, it } from "vitest";

import {
  checkpointerFor,
  researchGraph,
  runLangGraph,
} from "@/lib/frameworks/langgraph";
import { newNotebook, researchTools } from "@/lib/frameworks/tools";
import { type AgentStep, mockAgentModel } from "@/test/mock-model";

// Only save_finding and write_report are scripted: they need no network and
// no database.

const FINDING = {
  text: "Refunds take 5 days.",
  source: "knowledge://policies/refunds",
};
const SAVE: AgentStep = { calls: [{ tool: "save_finding", input: FINDING }] };
const STOP: AgentStep = { say: "I have what I need." };
const WRITE: AgentStep = {
  calls: [{ tool: "write_report", input: { report: "5 days." } }],
};

const tools = (notebook: Parameters<typeof researchTools>[0]) =>
  researchTools(notebook, { embedder: null });

// A model whose nth call throws, as a killed run would.
function dyingModel(nth: number, ...steps: AgentStep[]) {
  const model = mockAgentModel(...steps);
  const answer = model.doGenerate.bind(model);
  let calls = 0;
  model.doGenerate = async (options) => {
    calls += 1;
    if (calls === nth) throw new Error("killed");
    return answer(options);
  };
  return model;
}

describe("researchGraph", () => {
  it("resumes a killed run without redoing its findings", async () => {
    const model = dyingModel(2, SAVE, STOP, WRITE);
    const graph = researchGraph({
      model,
      tools,
      checkpointer: new MemorySaver(),
    });
    const config = { configurable: { thread_id: "t1" } };

    await expect(graph.invoke({ topic: "Refunds" }, config)).rejects.toThrow(
      "killed",
    );
    const saved = await graph.getState(config);
    expect(saved.values.findings).toEqual([FINDING]);

    const done = await graph.invoke(null, config);
    expect(done.report).toBe("5 days.");
    expect(done.findings).toEqual([FINDING]);
  });

  it("goes from research to the tools and back, then to write", async () => {
    const model = mockAgentModel(SAVE, STOP, WRITE);
    const graph = researchGraph({
      model,
      tools,
      checkpointer: new MemorySaver(),
    });

    const nodes: string[] = [];
    const stream = await graph.stream(
      { topic: "Refunds" },
      { configurable: { thread_id: "t2" }, streamMode: "updates" },
    );
    for await (const update of stream) nodes.push(...Object.keys(update));

    expect(nodes).toEqual(["plan", "research", "tools", "research", "write"]);
    const last = model.doGenerateCalls.at(-1)!;
    expect(last.tools?.map((t) => t.name)).toEqual(["write_report"]);
    expect(last.toolChoice).toEqual({
      type: "tool",
      toolName: "write_report",
    });
  });

  it("ends after the tools when research writes the report itself", async () => {
    const model = mockAgentModel(WRITE);
    const graph = researchGraph({
      model,
      tools,
      checkpointer: new MemorySaver(),
    });

    const done = await graph.invoke(
      { topic: "Refunds" },
      { configurable: { thread_id: "t3" } },
    );

    expect(done.report).toBe("5 days.");
    expect(model.doGenerateCalls).toHaveLength(1);
  });
});

describe("runLangGraph", () => {
  it("returns a result and fills the notebook", async () => {
    const notebook = newNotebook();
    const result = await runLangGraph({
      topic: "Refunds",
      model: mockAgentModel(SAVE, STOP, WRITE),
      threadId: "t4",
      checkpointer: new MemorySaver(),
      notebook,
    });

    expect(result).toMatchObject({
      framework: "langgraph",
      topic: "Refunds",
      report: "5 days.",
      findings: [FINDING],
      toolCalls: 2,
      usage: { inputTokens: 30, outputTokens: 15 },
    });
    expect(result.dollars).toBeGreaterThan(0);
    expect(notebook).toEqual({ findings: [FINDING], report: "5 days." });
  });

  it("continues a killed thread, and repeats no call for a finished one", async () => {
    const model = dyingModel(2, SAVE, STOP, WRITE);
    const run = {
      topic: "Refunds",
      model,
      threadId: "t5",
      checkpointer: new MemorySaver(),
    };

    await expect(runLangGraph(run)).rejects.toThrow("killed");
    const resumed = await runLangGraph(run);
    const calls = model.doGenerateCalls.length;
    const again = await runLangGraph(run);

    expect(resumed.findings).toEqual([FINDING]);
    expect(again.report).toBe("5 days.");
    expect(model.doGenerateCalls).toHaveLength(calls);
    await expect(runLangGraph({ ...run, topic: "VPN" })).rejects.toThrow(
      "another topic",
    );
  });
});

describe("checkpointerFor", () => {
  it("picks the checkpointer from the database URL", () => {
    expect(checkpointerFor("")).toBeInstanceOf(MemorySaver);
    expect(checkpointerFor("pglite://.data/pg")).toBeInstanceOf(MemorySaver);
    expect(checkpointerFor("postgres://localhost/x")).toBeInstanceOf(
      PostgresSaver,
    );
  });
});
