import { parseArgs } from "node:util";

import type { LanguageModel } from "ai";

import { ANTHROPIC_AUTHS, type AnthropicAuth } from "@/lib/config";
import {
  EFFORTS,
  type Effort,
  type ProviderName,
  type ToolCall,
} from "@/lib/providers";
import {
  type Agent,
  AGENTS,
  type Entry,
  type InvestigateOptions,
  investigate,
} from "@/lib/investigate";
import { research, type ResearchOptions } from "@/lib/research";
import type { Cost, Session, SessionOptions } from "@/lib/session";

// The terminal chat's flags and slash commands, kept apart from the terminal
// (cli/chat.ts) so tests can run them without a keyboard.

const PROVIDERS: readonly ProviderName[] = ["anthropic", "openai"];

export type ChatFlags = Omit<SessionOptions, "providers"> & {
  // How Claude signs in; unset means ANTHROPIC_AUTH from .env.local.
  auth?: AnthropicAuth;
};

export const HELP = `Type a message to talk to WorkBot. Commands:
  /model                       show the current model and the ones you can pick
  /model <provider> [model]    switch, keeping the conversation (e.g. /model openai gpt-5.4-mini)
  /model <model>               switch model on the same provider
  /system                      show the system prompt
  /system <text>               replace the system prompt
  /cost                        tokens and dollars so far, by model
  /research <question>         answer from company policies (and the web), with citations
  /investigate <question>      an analyst and 2 specialists investigate: each step live, then a report
  /help                        this list
  /exit                        leave (Ctrl-D works too)
Flags: --provider anthropic|openai  --model <id>  --effort low|medium|high
       --temperature 0-1  --max-tokens <n>
       --auth key|login   login: Claude through \`ant auth login\`, no key`;

function isProvider(value: string): value is ProviderName {
  return (PROVIDERS as readonly string[]).includes(value);
}

function isAuth(value: string): value is AnthropicAuth {
  return (ANTHROPIC_AUTHS as readonly string[]).includes(value);
}

function isEffort(value: string): value is Effort {
  return (EFFORTS as readonly string[]).includes(value);
}

// Reads the command-line flags. Throws an Error that names the bad flag.
export function parseChatFlags(args: string[]): ChatFlags {
  const { values } = parseArgs({
    args,
    strict: true,
    options: {
      provider: { type: "string" },
      model: { type: "string" },
      effort: { type: "string" },
      temperature: { type: "string" },
      "max-tokens": { type: "string" },
      auth: { type: "string" },
    },
  });

  const flags: ChatFlags = {};
  if (values.provider !== undefined) {
    if (!isProvider(values.provider)) {
      throw new Error(`--provider must be ${PROVIDERS.join(" or ")}.`);
    }
    flags.provider = values.provider;
  }
  if (values.model !== undefined) flags.model = values.model;
  if (values.effort !== undefined) {
    if (!isEffort(values.effort)) {
      throw new Error(`--effort must be ${EFFORTS.join(", ")}.`);
    }
    flags.effort = values.effort;
  }
  if (values.temperature !== undefined) {
    // Number("") is 0, which would pass the range check.
    const temperature = values.temperature.trim()
      ? Number(values.temperature)
      : NaN;
    if (!(temperature >= 0 && temperature <= 1)) {
      throw new Error("--temperature must be a number from 0 to 1.");
    }
    flags.temperature = temperature;
  }
  if (values["max-tokens"] !== undefined) {
    const maxTokens = Number(values["max-tokens"]);
    if (!Number.isInteger(maxTokens) || maxTokens < 1) {
      throw new Error("--max-tokens must be a whole number above 0.");
    }
    flags.maxTokens = maxTokens;
  }
  if (values.auth !== undefined) {
    if (!isAuth(values.auth)) {
      throw new Error(`--auth must be ${ANTHROPIC_AUTHS.join(" or ")}.`);
    }
    flags.auth = values.auth;
  }
  return flags;
}

function dollars(amount: number): string {
  return `$${amount.toFixed(6)}`;
}

export function formatCost(cost: Cost): string {
  if (cost.models.length === 0) return "No turns yet: $0.";
  const lines = cost.models.map(
    (m) =>
      `  ${m.provider}/${m.model}: ${m.turns} turn${m.turns === 1 ? "" : "s"}, ` +
      `${m.inputTokens} in + ${m.outputTokens} out = ` +
      (m.dollars === null ? "no price" : dollars(m.dollars)),
  );
  lines.push(
    `Total: ${cost.inputTokens} in + ${cost.outputTokens} out = ${dollars(cost.dollars)}`,
  );
  if (cost.unpriced.length > 0) {
    lines.push(`Not counted, no price for: ${cost.unpriced.join(", ")}`);
  }
  return lines.join("\n");
}

function describeModels(session: Session): string {
  const lines = [`Now: ${session.provider}/${session.model}`];
  for (const provider of PROVIDERS) {
    const ids = session.providers[provider].models.map((m) => m.id);
    lines.push(`  ${provider}: ${ids.join(", ")}`);
  }
  return lines.join("\n");
}

const DIM = "\x1b[2m";
const RESET = "\x1b[0m";

function oneLine(text: string, max: number): string {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
}

// A tool call as the terminal shows it, dimmed, on its own line:
//   ⚙ calculator {"expression":"1234 * 5678"} → 1234 * 5678 = 7006652
export function formatToolCall(call: ToolCall, color = true): string {
  const mark = call.isError ? "✗" : "⚙";
  const line = `${mark} ${call.name} ${oneLine(JSON.stringify(call.input), 120)} → ${oneLine(call.result, 120)}`;
  return color ? `\n${DIM}${line}${RESET}\n` : `\n${line}\n`;
}

export type CommandResult = {
  output: string;
  exit?: boolean;
  // /research's question: the caller runs runResearch with it.
  research?: string;
  // /investigate's question: the caller runs runInvestigation with it.
  investigate?: string;
};

// Runs a slash command. Returns null when the line is a message, not a command.
export function runCommand(
  session: Session,
  line: string,
): CommandResult | null {
  if (!line.startsWith("/")) return null;
  const [name, ...args] = line.trim().split(/\s+/);
  const rest = line.trim().slice(name.length).trim();

  switch (name) {
    case "/help":
      return { output: HELP };
    case "/exit":
      return { output: "Bye.", exit: true };
    case "/cost":
      return { output: formatCost(session.cost()) };
    case "/research":
      if (!rest) return { output: "Use /research <question>." };
      return { output: "", research: rest };
    case "/investigate":
      if (!rest) return { output: "Use /investigate <question>." };
      return { output: "", investigate: rest };
    case "/system":
      if (!rest) return { output: session.system };
      session.system = rest;
      return { output: "System prompt replaced." };
    case "/model": {
      if (args.length === 0) return { output: describeModels(session) };
      if (args.length > 2) return { output: "Use /model <provider> [model]." };
      const [first, second] = args;
      if (isProvider(first)) session.setModel(first, second);
      else if (second === undefined) session.setModel(session.provider, first);
      else return { output: `Unknown provider "${first}". Try /model.` };
      return {
        output: `Now on ${session.provider}/${session.model}; the conversation carries over.`,
      };
    }
    default:
      return { output: `Unknown command ${name}. Type /help.` };
  }
}

// Runs /research on the session's provider: each step dimmed, the answer
// streamed, and every call recorded so /cost counts the chain.
export async function runResearch(
  session: Session,
  question: string,
  write: (text: string) => void,
  options: ResearchOptions = {},
  color = true,
): Promise<string> {
  const dim = (line: string) =>
    color ? `${DIM}${line}${RESET}\n` : `${line}\n`;
  const answer = await research(
    question,
    session.providers[session.provider],
    {
      step: (message) => write(dim(`… ${message}`)),
      text: (delta) => write(delta),
      spend: (model, usage) => void session.record(model, usage, "research"),
    },
    options,
  );
  write("\n");
  return answer;
}

// One log entry on one line: the clock and the agent, then · for a thought,
// ⚙ (✗ when it failed) for a tool call, or ✓ for a finish with its steps
// and dollars. Entries are typed records; this is the only place that turns
// them into text.
export function formatEntry(entry: Entry): string {
  const clock = entry.at.toTimeString().slice(0, 8);
  const head = `${clock} ${entry.agent.padEnd(9)}`;
  switch (entry.kind) {
    case "thought":
      return `${head} · ${oneLine(entry.text, 200)}`;
    case "tool":
      return `${head} ${entry.failed ? "✗" : "⚙"} ${entry.name} ${oneLine(JSON.stringify(entry.input), 120)} → ${oneLine(entry.result, 120)}`;
    case "done":
      return `${head} ✓ ${entry.outcome} · ${entry.steps} step${entry.steps === 1 ? "" : "s"} · ${dollars(entry.dollars)}`;
  }
}

// The bill by agent and in all, on one line.
export function formatAgentCost(
  cost: Record<Agent, number>,
  total: number,
): string {
  return `Cost: ${AGENTS.map((a) => `${a} ${dollars(cost[a])}`).join(" · ")} · total ${dollars(total)}`;
}

// Runs /investigate: the analyst and its 2 specialists, one line per log
// entry as it happens (thoughts and tool calls dimmed), then the report and
// the cost by agent. Each agent's tokens are recorded on the session, so
// /cost counts them.
export async function runInvestigation(
  session: Session,
  question: string,
  write: (text: string) => void,
  options: {
    analyst: { model: LanguageModel; id: string };
    specialist: { model: LanguageModel; id: string };
    limits?: InvestigateOptions["limits"];
    braveSearchKey?: string;
  },
  color = true,
): Promise<string> {
  const dim = (line: string) =>
    color ? `${DIM}${line}${RESET}\n` : `${line}\n`;
  const { report, usage, run, cost, total } = await investigate(
    question,
    { analyst: options.analyst.model, specialist: options.specialist.model },
    {
      limits: options.limits,
      braveSearchKey: options.braveSearchKey,
      on: {
        log: (entry) =>
          write(
            entry.kind === "done"
              ? `${formatEntry(entry)}\n`
              : dim(formatEntry(entry)),
          ),
      },
    },
  );
  await session.record(options.analyst.id, usage.analyst, "investigate");
  for (const agent of ["knowledge", "web"] as const) {
    if (usage[agent].inputTokens > 0) {
      await session.record(options.specialist.id, usage[agent], "investigate");
    }
  }
  write(`\n${report}\n\n`);
  write(`${formatAgentCost(cost, total)} (${run.stopped})\n`);
  return report;
}
