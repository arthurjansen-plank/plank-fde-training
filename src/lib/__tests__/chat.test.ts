import { describe, expect, it } from "vitest";

import {
  formatCost,
  formatToolCall,
  parseChatFlags,
  runCommand,
  formatAgentCost,
  formatEntry,
  runInvestigation,
} from "@/lib/chat";
import { Session } from "@/lib/session";
import { fakeProvider } from "@/test/fake-provider";
import { mockAgentModel } from "@/test/mock-model";

function session() {
  return new Session({
    providers: {
      anthropic: fakeProvider("anthropic", [
        { id: "claude-a", inputPerMillion: 1, outputPerMillion: 5 },
      ]).provider,
      openai: fakeProvider("openai", [
        { id: "gpt-a", inputPerMillion: 2, outputPerMillion: 10 },
        { id: "gpt-b", inputPerMillion: 1, outputPerMillion: 1 },
      ]).provider,
    },
  });
}

describe("parseChatFlags", () => {
  it("reads every flag", () => {
    expect(
      parseChatFlags([
        "--provider",
        "openai",
        "--model",
        "gpt-b",
        "--effort",
        "high",
        "--temperature",
        "0.2",
        "--max-tokens",
        "800",
        "--auth",
        "login",
      ]),
    ).toEqual({
      provider: "openai",
      model: "gpt-b",
      effort: "high",
      temperature: 0.2,
      maxTokens: 800,
      auth: "login",
    });
    expect(parseChatFlags([])).toEqual({});
  });

  it("refuses bad values and unknown flags, naming the flag", () => {
    expect(() => parseChatFlags(["--provider", "gemini"])).toThrow(
      "--provider",
    );
    expect(() => parseChatFlags(["--effort", "max"])).toThrow("--effort");
    expect(() => parseChatFlags(["--temperature", "2"])).toThrow(
      "--temperature",
    );
    expect(() => parseChatFlags(["--max-tokens", "0"])).toThrow("--max-tokens");
    expect(() => parseChatFlags(["--auth", "oauth"])).toThrow("--auth");
    expect(() => parseChatFlags(["--verbose"])).toThrow();
  });

  it("refuses an empty temperature", () => {
    expect(() => parseChatFlags(["--temperature", ""])).toThrow(
      /--temperature/,
    );
    expect(() => parseChatFlags(["--temperature", " "])).toThrow(
      /--temperature/,
    );
    expect(parseChatFlags(["--temperature", "0"])).toEqual({ temperature: 0 });
  });
});

describe("runCommand", () => {
  it("leaves plain messages alone", () => {
    expect(runCommand(session(), "hello /model")).toBeNull();
  });

  it("/model switches provider, or model on the same provider", () => {
    const s = session();
    expect(runCommand(s, "/model")?.output).toContain(
      "Now: anthropic/claude-a",
    );
    expect(runCommand(s, "/model openai gpt-b")?.output).toContain(
      "openai/gpt-b",
    );
    expect(runCommand(s, "/model gpt-a")?.output).toContain("openai/gpt-a");
    expect(runCommand(s, "/model gemini pro")?.output).toContain(
      'Unknown provider "gemini"',
    );
    expect(s.model).toBe("gpt-a");
  });

  it("/system shows the prompt, or replaces it", () => {
    const s = session();
    expect(runCommand(s, "/system")?.output).toMatch(/^You are WorkBot/);
    runCommand(s, "/system Answer like a pirate.");
    expect(s.system).toBe("Answer like a pirate.");
  });

  it("/help lists the commands, /exit leaves, others are unknown", () => {
    const s = session();
    const help = runCommand(s, "/help")?.output ?? "";
    for (const name of ["/model", "/system", "/cost", "/help", "/exit"]) {
      expect(help).toContain(name);
    }
    expect(runCommand(s, "/exit")).toEqual({ output: "Bye.", exit: true });
    expect(runCommand(s, "/nope")?.output).toContain("Unknown command");
  });

  it("/cost shows tokens and dollars by model, and names unpriced ones", async () => {
    const s = session();
    expect(runCommand(s, "/cost")?.output).toBe("No turns yet: $0.");
    await s.send("1", { text: () => {} });
    s.setModel("openai", "gpt-new");
    await s.send("2", { text: () => {} });

    const output = formatCost(s.cost());
    expect(output).toContain(
      "anthropic/claude-a: 1 turn, 1 in + 1 out = $0.000006",
    );
    expect(output).toContain("openai/gpt-new: 1 turn, 1 in + 1 out = no price");
    expect(output).toContain("Total: 2 in + 2 out = $0.000006");
    expect(output).toContain("Not counted, no price for: gpt-new");
  });
});

describe("formatToolCall", () => {
  it("shows the tool, its input and its result on one dimmed line", () => {
    const call = {
      name: "calculator",
      input: { expression: "1234 * 5678" },
      result: "1234 * 5678 = 7006652",
      isError: false,
    };
    expect(formatToolCall(call, false)).toBe(
      '\n⚙ calculator {"expression":"1234 * 5678"} → 1234 * 5678 = 7006652\n',
    );
    expect(formatToolCall(call)).toContain("\x1b[2m");
  });

  it("marks a failed call and shortens long results", () => {
    const line = formatToolCall(
      { name: "read_url", input: {}, result: "x".repeat(500), isError: true },
      false,
    );
    expect(line).toMatch(/^\n✗ read_url \{\} → x+…\n$/);
    expect(line.length).toBeLessThan(150);
  });
});

describe("/investigate", () => {
  it("takes a question, or says how to use it", () => {
    expect(runCommand(session(), "/investigate")?.output).toBe(
      "Use /investigate <question>.",
    );
    expect(runCommand(session(), "/investigate Who approves refunds?")).toEqual(
      {
        output: "",
        investigate: "Who approves refunds?",
      },
    );
    expect(runCommand(session(), "/help")?.output).toContain("/investigate");
  });

  it("prints one line per entry with the clock and the agent, then the report and the cost by agent", async () => {
    const chat = session();
    const analyst = mockAgentModel(
      {
        say: "I'll ask the knowledge base.",
        calls: [
          { tool: "ask_knowledge_base", input: { question: "Refunds?" } },
        ],
      },
      {
        calls: [
          {
            tool: "write_report",
            input: { report: "Up to US$200 [policies/refunds]." },
          },
        ],
      },
    );
    const specialist = mockAgentModel(
      {
        say: "I'll search for refunds.",
        calls: [{ tool: "find", input: { query: "refund" } }],
      },
      { calls: [{ tool: "answer", input: { answer: "Up to US$200." } }] },
    );
    let out = "";
    const report = await runInvestigation(
      chat,
      "Who approves refunds?",
      (text) => (out += text),
      {
        analyst: { model: analyst, id: "claude-haiku-5-5" },
        specialist: { model: specialist, id: "claude-haiku-5-5" },
      },
      false,
    );
    expect(report).toBe("Up to US$200 [policies/refunds].");
    const lines = out.split("\n");
    const clock = /^\d\d:\d\d:\d\d /;
    expect(lines[0]).toMatch(clock);
    expect(lines[0].slice(9)).toBe("analyst   · I'll ask the knowledge base.");
    expect(lines[1].slice(9)).toBe("knowledge · I'll search for refunds.");
    expect(lines[2].slice(9)).toMatch(
      /^knowledge ⚙ find \{"query":"refund"(,"limit":10)?\} → \d+ hits, ranked by words:/,
    );
    expect(lines[3].slice(9)).toMatch(/^knowledge ⚙ answer /);
    expect(lines[4].slice(9)).toMatch(
      /^knowledge ✓ answered · 2 steps · \$0\.\d+$/,
    );
    expect(lines[5].slice(9)).toMatch(/^analyst   ⚙ ask_knowledge_base /);
    expect(lines[6].slice(9)).toMatch(/^analyst   ⚙ write_report /);
    expect(lines[7].slice(9)).toMatch(/^analyst   ✓ answered · 2 steps/);
    expect(out).toContain("\nUp to US$200 [policies/refunds].\n");
    expect(lines.at(-2)).toMatch(
      /^Cost: analyst \$0\.\d+ · knowledge \$0\.\d+ · web \$0(\.0+)? · total \$0\.\d+ \(answered\)$/,
    );
    // /cost counts both agents' runs.
    expect(chat.turns.slice(-2)).toMatchObject([
      {
        model: "claude-haiku-5-5",
        usage: { inputTokens: 20, outputTokens: 10 },
      },
      {
        model: "claude-haiku-5-5",
        usage: { inputTokens: 20, outputTokens: 10 },
      },
    ]);
  });

  it("formats each kind of entry, and a failed call with ✗", () => {
    const at = new Date(2026, 11, 15, 9, 5, 7);
    expect(
      formatEntry({
        at,
        agent: "web",
        kind: "thought",
        text: "I'll\nread it.",
      }),
    ).toBe("09:05:07 web       · I'll read it.");
    expect(
      formatEntry({
        at,
        agent: "web",
        kind: "tool",
        name: "read_url",
        input: { url: "file:///etc/passwd" },
        result: "Only http and https URLs can be read, not file:",
        failed: true,
      }),
    ).toBe(
      '09:05:07 web       ✗ read_url {"url":"file:///etc/passwd"} → Only http and https URLs can be read, not file:',
    );
    expect(
      formatEntry({
        at,
        agent: "analyst",
        kind: "done",
        outcome: "steps",
        steps: 1,
        dollars: 0.0123,
      }),
    ).toBe("09:05:07 analyst   ✓ steps · 1 step · $0.012300");
    expect(
      formatAgentCost({ analyst: 0.002, knowledge: 0.0056, web: 0 }, 0.0076),
    ).toBe(
      "Cost: analyst $0.002000 · knowledge $0.005600 · web $0.000000 · total $0.007600",
    );
  });
});
