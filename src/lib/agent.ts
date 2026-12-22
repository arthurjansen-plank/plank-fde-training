import {
  generateText,
  type LanguageModel,
  type ModelMessage,
  tool as aiTool,
  type ToolResultPart,
  type ToolSet,
} from "ai";

import { priceOf, pricedId } from "@/lib/providers";
import type { Tool } from "@/lib/tool";

// An agent, written from scratch: a loop that asks the model what to do,
// runs the tools it picks, hands back the results and asks again (ReAct:
// the model says what it is about to do, acts, reads what happened, and
// goes on). The Day 7 tool loop runs inside one chat turn; this one runs a
// whole task on its own, until the model answers in text or calls the tool
// that ends the task (`done`), and within explicit limits.
//
//   while (not done && steps < max) {
//     response = model(messages)            // what next?
//     if (no tool calls) done               // it answered
//     results = run(tool calls)              // act
//     messages.push(response, results)       // observe
//   }
//
// The tools are declared to the model without `execute`, so generateText
// stops after one call and returns the calls; this loop runs them itself.

// Why a run ended: the model answered (in text, or through the done tool),
// or a limit ran out. Each limit ends the run with what it has so far.
export type Stopped = "answered" | "steps" | "dollars" | "time";

export type AgentLimits = {
  // The most model calls in a run.
  steps: number;
  // The most the run may spend, from the model's price per token.
  dollars: number;
  // The most the run may take, in seconds, model calls and tools included.
  seconds: number;
};

export const DEFAULT_LIMITS: AgentLimits = {
  steps: 15,
  dollars: 0.25,
  seconds: 180,
};

// One tool call, once it has run.
export type AgentToolCall = {
  id: string;
  name: string;
  input: unknown;
  // The result as the model reads it: the tool's text, or the error.
  result: string;
  failed: boolean;
};

export type AgentEvents = {
  // The model's words between tool calls: what it is about to do and why.
  thought?(text: string): void;
  // Each tool call, once it has run.
  tool?(call: AgentToolCall): void;
};

export type AgentUsage = {
  inputTokens: number;
  outputTokens: number;
  dollars: number;
};

export type AgentRun = {
  stopped: Stopped;
  // The answer: the done tool's result, or the model's final text. Empty
  // when a limit ended the run first.
  answer: string;
  // How many model calls the run made.
  steps: number;
  usage: AgentUsage;
  // Every tool call, in order.
  calls: AgentToolCall[];
  // The whole conversation, for logs and debugging.
  messages: ModelMessage[];
};

// The tools as the model sees them: name, description and input schema,
// with no execute, so the loop decides how each one runs.
function declare(tools: Tool[]): ToolSet {
  return Object.fromEntries(
    tools.map((t) => [
      t.name,
      aiTool({ description: t.description, inputSchema: t.input }),
    ]),
  );
}

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

// Runs one call: checks the input against the tool's schema, then runs it.
// A failure never escapes: it becomes an error the model reads and can act
// on (try another input, another tool, or say it can't).
async function runTool(
  tools: Map<string, Tool>,
  name: string,
  input: unknown,
  signal: AbortSignal,
): Promise<{ result: string; failed: boolean }> {
  const tool = tools.get(name);
  if (!tool) {
    return {
      result: `There is no tool called "${name}". Use one of: ${[...tools.keys()].join(", ")}.`,
      failed: true,
    };
  }
  const parsed = tool.input.safeParse(input);
  if (!parsed.success) {
    return {
      result: `Invalid input for ${name}: ${parsed.error.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ")}`,
      failed: true,
    };
  }
  try {
    return { result: await tool.run(parsed.data, { signal }), failed: false };
  } catch (error) {
    return { result: errorMessage(error), failed: true };
  }
}

// What a call cost, from a price per million tokens.
function dollarsFor(
  price: { inputPerMillion: number; outputPerMillion: number },
  usage: { inputTokens?: number; outputTokens?: number },
): number {
  return (
    ((usage.inputTokens ?? 0) * price.inputPerMillion +
      (usage.outputTokens ?? 0) * price.outputPerMillion) /
    1_000_000
  );
}

// Thrown inside the loop when the time limit runs out.
class OutOfTime extends Error {}

export async function runAgent(options: {
  model: LanguageModel;
  // The agent's role, its constraints and when it stops.
  system: string;
  // What to do, as the first user message.
  task: string;
  tools: Tool[];
  // The name of the tool that ends the task: its result is the answer.
  done: string;
  limits?: Partial<AgentLimits>;
  on?: AgentEvents;
  maxOutputTokens?: number;
  // Dollars the run's tools spent on models of their own (a browser agent),
  // so far: they count against the dollar limit with the run's own calls.
  spent?: () => number;
  // Ends the run early, as the time limit does: a caller's own deadline,
  // such as the analyst's when this run is one of its specialists.
  signal?: AbortSignal;
}): Promise<AgentRun> {
  const limits = { ...DEFAULT_LIMITS, ...options.limits };
  const tools = new Map(options.tools.map((t) => [t.name, t]));
  if (!tools.has(options.done)) {
    throw new Error(`The done tool "${options.done}" is not in the tools.`);
  }
  // Without a price the dollar limit could not hold, so refuse to start.
  const modelId =
    typeof options.model === "string" ? options.model : options.model.modelId;
  const price = priceOf(modelId);
  if (!price) {
    throw new Error(
      `No price for the model "${modelId}": add it to the lists in src/lib/providers.ts.`,
    );
  }

  // One deadline for the whole run: each model call gets it as its abort
  // signal, and each tool call is raced against it.
  const timeout = AbortSignal.timeout(limits.seconds * 1000);
  const deadline = options.signal
    ? AbortSignal.any([timeout, options.signal])
    : timeout;
  const outOfTime = new Promise<never>((_, reject) => {
    const fail = () => reject(new OutOfTime());
    if (deadline.aborted) fail();
    else deadline.addEventListener("abort", fail, { once: true });
  });
  outOfTime.catch(() => {}); // only ever read through a race

  const declared = declare(options.tools);
  const messages: ModelMessage[] = [{ role: "user", content: options.task }];
  const calls: AgentToolCall[] = [];
  const usage: AgentUsage = { inputTokens: 0, outputTokens: 0, dollars: 0 };
  let steps = 0;
  const total = () => usage.dollars + (options.spent?.() ?? 0);
  const run = (stopped: Stopped, answer = ""): AgentRun => ({
    stopped,
    answer,
    steps,
    usage,
    calls,
    messages,
  });

  try {
    while (steps < limits.steps) {
      if (total() >= limits.dollars) return run("dollars");
      steps += 1;
      const response = await Promise.race([
        generateText({
          model: options.model,
          instructions: options.system,
          messages,
          tools: declared,
          maxOutputTokens: options.maxOutputTokens,
          abortSignal: deadline,
        }),
        outOfTime,
      ]);
      usage.inputTokens += response.usage.inputTokens ?? 0;
      usage.outputTokens += response.usage.outputTokens ?? 0;
      // A fallback may have answered: price the step by the model that did.
      usage.dollars += dollarsFor(
        priceOf(pricedId(modelId, response.response.modelId)) ?? price,
        response.usage,
      );
      // The model's message only. For a call the SDK can't accept (an input
      // that doesn't fit the schema, an unknown tool) it adds an error result
      // of its own; this loop answers every call itself below, and a second
      // result for one call is refused by Anthropic with a 400.
      messages.push(
        ...response.response.messages.filter((m) => m.role !== "tool"),
      );

      const text = response.text.trim();
      if (response.toolCalls.length === 0) return run("answered", text);
      if (text) options.on?.thought?.(text);

      // Act: every call of this step, in order, then one tool message with
      // all the results, as the model expects them.
      // Over budget after this call: start no new work, except the done
      // tool, so a report the model has already written is not thrown away.
      const overBudget = total() >= limits.dollars;
      const results: ToolResultPart[] = [];
      let answer: string | undefined;
      for (const call of response.toolCalls) {
        // Once the done tool has run, the task is over: the calls after it
        // in the same response never run (they could have side effects), but
        // each still gets a result, so the history stays one the model accepts.
        const skip =
          answer !== undefined
            ? "Not run: the task had ended."
            : overBudget && call.toolName !== options.done
              ? "Not run: the run reached its dollar limit."
              : undefined;
        if (skip) {
          results.push({
            type: "tool-result",
            toolCallId: call.toolCallId,
            toolName: call.toolName,
            output: { type: "error-text", value: skip },
          });
          continue;
        }
        // The tool gets the deadline, so a cancellable one (a fetch) stops
        // for real; the race also ends the wait on one that can't.
        const { result, failed } = await Promise.race([
          runTool(tools, call.toolName, call.input, deadline),
          outOfTime,
        ]);
        const done: AgentToolCall = {
          id: call.toolCallId,
          name: call.toolName,
          input: call.input,
          result,
          failed,
        };
        calls.push(done);
        options.on?.tool?.(done);
        results.push({
          type: "tool-result",
          toolCallId: call.toolCallId,
          toolName: call.toolName,
          output: failed
            ? { type: "error-text", value: result }
            : { type: "text", value: result },
        });
        if (call.toolName === options.done && !failed) answer = result;
      }
      messages.push({ role: "tool", content: results });
      if (answer !== undefined) return run("answered", answer);
      if (overBudget) return run("dollars");
    }
    return run("steps");
  } catch (error) {
    // The deadline cut a model call or a tool short: stop with what we have.
    if (error instanceof OutOfTime || deadline.aborted) return run("time");
    throw error;
  }
}
