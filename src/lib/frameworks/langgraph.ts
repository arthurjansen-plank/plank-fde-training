import {
  Annotation,
  type BaseCheckpointSaver,
  END,
  MemorySaver,
  START,
  StateGraph,
} from "@langchain/langgraph";
import { PostgresSaver } from "@langchain/langgraph-checkpoint-postgres";
import {
  generateText,
  type LanguageModel,
  type ModelMessage,
  tool as aiTool,
  type ToolResultPart,
  type ToolSet,
} from "ai";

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
import type { Usage } from "@/lib/providers";
import type { Tool } from "@/lib/tool";

// The research agent as an explicit graph:
//
//   plan → research ⇄ tools
//             └──────→ write
//
// Every node's result is checkpointed under the run's thread id, so a killed
// run continues from the last node that finished.

const DONE_TOOL = "write_report";

const append = <T>() =>
  Annotation<T[]>({
    reducer: (all, more) => all.concat(more),
    default: () => [],
  });

const State = Annotation.Root({
  topic: Annotation<string>(),
  messages: append<ModelMessage>(),
  findings: append<Notebook["findings"][number]>(),
  report: Annotation<string | null>(),
  usage: Annotation<Usage>({
    reducer: (a, b) => ({
      inputTokens: a.inputTokens + b.inputTokens,
      outputTokens: a.outputTokens + b.outputTokens,
    }),
    default: () => ({ inputTokens: 0, outputTokens: 0 }),
  }),
  toolCalls: Annotation<number>({
    reducer: (a, b) => a + b,
    default: () => 0,
  }),
  // Model calls made by research, to hold the run to MAX_STEPS.
  steps: Annotation<number>({ reducer: (a, b) => a + b, default: () => 0 }),
});

type ResearchState = typeof State.State;

// The tools as the model sees them, with no execute: the graph runs them.
function declare(tools: Tool[]): ToolSet {
  return Object.fromEntries(
    tools.map((t) => [
      t.name,
      aiTool({ description: t.description, inputSchema: t.input }),
    ]),
  );
}

// The calls in the last thing the model said.
function pendingCalls(messages: ModelMessage[]) {
  const last = messages.at(-1);
  if (last?.role !== "assistant" || typeof last.content === "string") return [];
  return last.content.filter((part) => part.type === "tool-call");
}

// Runs the calls in order. A failure becomes an error the model reads; after
// write_report the task is over, so the rest don't run.
async function runCalls(
  calls: ReturnType<typeof pendingCalls>,
  tools: Tool[],
  notebook: Notebook,
): Promise<ToolResultPart[]> {
  const results: ToolResultPart[] = [];
  for (const { toolCallId, toolName, input } of calls) {
    let output: ToolResultPart["output"];
    const tool = tools.find((t) => t.name === toolName);
    if (notebook.report !== null) {
      output = { type: "error-text", value: "Not run: the task had ended." };
    } else if (!tool) {
      output = {
        type: "error-text",
        value: `There is no tool called "${toolName}".`,
      };
    } else {
      try {
        const value = await tool.run(input as Record<string, unknown>);
        output = { type: "text", value };
      } catch (error) {
        const value = error instanceof Error ? error.message : String(error);
        output = { type: "error-text", value };
      }
    }
    results.push({ type: "tool-result", toolCallId, toolName, output });
  }
  return results;
}

export function researchGraph({
  model,
  tools,
  checkpointer,
}: {
  model: LanguageModel;
  // The tools over a notebook: each node that runs calls gets its own, and
  // returns what was saved in it as state.
  tools: (notebook: Notebook) => Tool[];
  checkpointer: BaseCheckpointSaver;
}) {
  const declared = declare(tools(newNotebook()));

  async function ask(
    messages: ModelMessage[],
    options: {
      tools: ToolSet;
      toolChoice?: { type: "tool"; toolName: string };
    },
  ) {
    const response = await generateText({
      model,
      instructions: RESEARCH_INSTRUCTIONS,
      messages,
      ...options,
    });
    return {
      response,
      // The model's message only: every call is answered by the graph, and a
      // second result for one call is refused.
      said: response.response.messages.filter((m) => m.role !== "tool"),
      usage: {
        inputTokens: response.usage.inputTokens ?? 0,
        outputTokens: response.usage.outputTokens ?? 0,
      },
    };
  }

  function plan({ topic }: ResearchState) {
    const first: ModelMessage = { role: "user", content: `Topic: ${topic}` };
    return { messages: [first], report: null };
  }

  async function research({ messages }: ResearchState) {
    const { said, usage } = await ask(messages, { tools: declared });
    return { messages: said, usage, steps: 1 };
  }

  async function act({ messages }: ResearchState) {
    const notebook = newNotebook();
    const calls = pendingCalls(messages);
    const content = await runCalls(calls, tools(notebook), notebook);
    const results: ModelMessage = { role: "tool", content };
    return {
      messages: [results],
      findings: notebook.findings,
      report: notebook.report,
      toolCalls: calls.length,
    };
  }

  async function write({ messages }: ResearchState) {
    // A conversation that ends with the model's own words would be read as
    // the start of its next answer, so ask in a new message.
    const request: ModelMessage = {
      role: "user",
      content: "Now write the report with write_report.",
    };
    const { response, said, usage } = await ask([...messages, request], {
      tools: { [DONE_TOOL]: declared[DONE_TOOL] },
      toolChoice: { type: "tool", toolName: DONE_TOOL },
    });
    const notebook = newNotebook();
    const all: ModelMessage[] = [request, ...said];
    const calls = pendingCalls(all);
    const content = await runCalls(calls, tools(notebook), notebook);
    if (content.length > 0) all.push({ role: "tool", content });
    return {
      messages: all,
      // A report the tool refused (too long) is still better than none.
      report:
        notebook.report ??
        (response.text ||
          String((calls[0]?.input as { report?: unknown })?.report ?? "")),
      usage,
      toolCalls: calls.length,
    };
  }

  return (
    new StateGraph(State)
      .addNode("plan", plan)
      .addNode("research", research)
      .addNode("tools", act)
      .addNode("write", write)
      .addEdge(START, "plan")
      .addEdge("plan", "research")
      .addConditionalEdges(
        "research",
        ({ messages }) =>
          pendingCalls(messages).length > 0 ? "tools" : "write",
        ["tools", "write"],
      )
      // The last of the MAX_STEPS model calls is kept for write.
      .addConditionalEdges(
        "tools",
        ({ report, steps }) => {
          if (report !== null) return END;
          return steps < MAX_STEPS - 1 ? "research" : "write";
        },
        ["research", "write", END],
      )
      .addEdge("write", END)
      .compile({ checkpointer })
  );
}

// Postgres keeps checkpoints across processes; anything else keeps them in
// memory. A PostgresSaver connects on first use.
export function checkpointerFor(databaseUrl: string): BaseCheckpointSaver {
  return /^postgres(ql)?:\/\//.test(databaseUrl)
    ? PostgresSaver.fromConnString(databaseUrl)
    : new MemorySaver();
}

// Researches a topic on a thread. A thread a killed run left behind continues
// where it stopped; a finished one gives its result again.
export async function runLangGraph({
  topic,
  model,
  threadId,
  checkpointer,
  notebook,
}: {
  topic: string;
  model: LanguageModel;
  threadId: string;
  checkpointer: BaseCheckpointSaver;
  // Filled with the run's findings and report.
  notebook?: Notebook;
}): Promise<ResearchResult> {
  const start = Date.now();
  // Creates the tables; safe to run again.
  if (checkpointer instanceof PostgresSaver) await checkpointer.setup();
  const graph = researchGraph({ model, tools: researchTools, checkpointer });
  const config = {
    configurable: { thread_id: threadId },
    // Research and tools take 2 graph steps a model call.
    recursionLimit: 2 * MAX_STEPS + 5,
    // Each checkpoint is saved before the next node starts.
    durability: "sync" as const,
  };

  const saved = await graph.getState(config);
  const { topic: savedTopic } = saved.values as Partial<ResearchState>;
  if (savedTopic !== undefined && savedTopic !== topic) {
    throw new Error(`Thread "${threadId}" holds another topic: ${savedTopic}`);
  }
  const unfinished = saved.next.length > 0;
  const state: ResearchState =
    !unfinished && savedTopic !== undefined
      ? (saved.values as ResearchState)
      : await graph.invoke(unfinished ? null : { topic }, config);

  const report = state.report ?? "";
  if (notebook) {
    notebook.findings.push(...state.findings);
    notebook.report = report;
  }
  return toResult({
    framework: "langgraph",
    topic,
    report,
    findings: state.findings,
    toolCalls: state.toolCalls,
    usage: state.usage,
    model: typeof model === "string" ? model : model.modelId,
    start,
    end: Date.now(),
  });
}
