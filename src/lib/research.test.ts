import { describe, expect, it, vi } from "vitest";

import { runCommand, runResearch } from "@/lib/chat";
import { ANTHROPIC_MODELS, OPENAI_MODELS } from "@/lib/providers";
import { research, type ResearchEvents } from "@/lib/research";
import { Session } from "@/lib/session";
import { type FakeReply, fakeProvider } from "@/test/fake-provider";

// The chain on a scripted provider: each call takes the next reply, so the
// tests see the order of calls, the model of each and what each was sent.

const QUESTION = "How much can a support agent refund without approval?";
const usage = { inputTokens: 100, outputTokens: 20 };
const reply = (...text: string[]): FakeReply => ({ text, usage });

const PLAN = reply('{"policies": ["refunds"], "searches": []}');
const FACTS = reply("- Support agents refund up to US$200 per order.");
const ANSWER = reply(
  "A support agent can refund up to US$200 per order [1].",
  "\n\nSources:\n[1] Refunds policy, /policies/refunds",
);

function events() {
  const log = {
    steps: [] as string[],
    text: "",
    spent: [] as string[],
  };
  const on: ResearchEvents = {
    step: (m) => log.steps.push(m),
    text: (d) => (log.text += d),
    spend: (model) => log.spent.push(model),
  };
  return { on, log };
}

describe("research()", () => {
  it("plans on the small model, then extracts and writes on the large one, citing the policy", async () => {
    const claude = fakeProvider("anthropic", ANTHROPIC_MODELS, [
      PLAN,
      FACTS,
      ANSWER,
    ]);
    const { on, log } = events();
    const answer = await research(QUESTION, claude.provider, on, {
      braveSearchKey: "",
    });

    expect(claude.received.map((c) => c.model)).toEqual([
      "claude-haiku-5-5",
      "claude-sonnet-5-5",
      "claude-sonnet-5-5",
    ]);
    expect(log.spent).toEqual(claude.received.map((c) => c.model));

    // The planner sees every policy, and web search is off without a key.
    const planPrompt = claude.received[0].system;
    expect(planPrompt).toContain("- refunds: Refunds.");
    expect(planPrompt).toContain("- expenses: Expenses.");
    expect(planPrompt).toContain("Web search is off");

    // The extractor reads the policy itself.
    expect(claude.received[1].messages[0].content).toContain(
      "Support agents** can refund up to **US$200**",
    );
    // The writer gets numbered notes, and must cite after every fact.
    const notes = claude.received[2].messages[0].content;
    expect(notes).toContain("[1] Refunds policy (/policies/refunds)");
    expect(notes).toContain("US$200 per order");
    expect(claude.received[2].system).toContain("citation like [1]");

    expect(answer).toMatch(/US\$200 per order \[1\]/);
    expect(answer).toContain("[1] Refunds policy, /policies/refunds");
    expect(log.text).toBe(answer);
    expect(log.steps).toEqual([
      "Planning sources (claude-haiku-5-5)…",
      "Reading policy refunds…",
      "Extracting facts from 1 source (claude-sonnet-5-5)…",
      "Writing the answer (claude-sonnet-5-5)…",
    ]);
  });

  it("asks once more when the plan isn't valid JSON, sending the error back", async () => {
    const claude = fakeProvider("anthropic", ANTHROPIC_MODELS, [
      reply("Sure! I'd read the refunds policy."),
      PLAN,
      FACTS,
      ANSWER,
    ]);
    const { on, log } = events();
    await research(QUESTION, claude.provider, on, { braveSearchKey: "" });

    expect(claude.received).toHaveLength(4);
    const retry = claude.received[1].messages;
    expect(retry.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    expect(retry[2].content).toMatch(/^That plan was invalid: not JSON/);
    expect(log.steps).toContain(
      "The plan wasn't valid JSON; asking once more.",
    );
  });

  it("refuses a policy that doesn't exist, and gives up after a second bad plan", async () => {
    const claude = fakeProvider("anthropic", ANTHROPIC_MODELS, [
      reply('{"policies": ["payroll"], "searches": []}'),
      reply('```json\n{"policies": ["bonus"], "searches": []}\n```'),
    ]);
    const { on } = events();
    await expect(
      research(QUESTION, claude.provider, on, { braveSearchKey: "" }),
    ).rejects.toThrow(/invalid twice: policies\.0/);
    expect(claude.received[1].messages[2].content).toContain("policies.0");
    expect(claude.received).toHaveLength(2);
  });

  it("with web search, reads the top result of each search as a numbered source", async () => {
    const claude = fakeProvider("anthropic", ANTHROPIC_MODELS, [
      reply('{"policies": ["refunds"], "searches": ["consumer refund law"]}'),
      FACTS,
      reply("- Card refunds take 5 to 10 days."),
      ANSWER,
    ]);
    const search = vi.fn(async () => [{ url: "https://example.com/law" }]);
    const read = vi.fn(async (url: string) => ({
      url,
      title: "Refund law",
      text: "Card refunds take 5 to 10 days.",
    }));
    const { on, log } = events();
    await research(QUESTION, claude.provider, on, { search, read });

    expect(search).toHaveBeenCalledWith("consumer refund law");
    expect(read).toHaveBeenCalledWith("https://example.com/law");
    expect(claude.received[0].system).toContain("web searches");
    const notes = claude.received[3].messages[0].content;
    expect(notes).toContain("[1] Refunds policy (/policies/refunds)");
    expect(notes).toContain("[2] Refund law (https://example.com/law)");
    expect(log.steps[1]).toBe(
      'Reading policy refunds, search "consumer refund law"…',
    );
  });

  it("leaves sources with nothing relevant out of the notes, and skips a failed search", async () => {
    const claude = fakeProvider("anthropic", ANTHROPIC_MODELS, [
      reply('{"policies": ["refunds", "travel"], "searches": ["x"]}'),
      FACTS,
      reply("Nothing relevant."),
      ANSWER,
    ]);
    const search = vi.fn(async () => {
      throw new Error("Brave Search answered 429.");
    });
    const { on, log } = events();
    await research(QUESTION, claude.provider, on, { search });

    const notes = claude.received[3].messages[0].content;
    expect(notes).toContain("[1] Refunds policy");
    expect(notes).not.toContain("Travel policy");
    expect(log.steps).toContain(
      'Skipped the search "x": Brave Search answered 429.',
    );
  });

  it("uses OpenAI's small and large models on OpenAI", async () => {
    const gpt = fakeProvider("openai", OPENAI_MODELS, [PLAN, FACTS, ANSWER]);
    await research(QUESTION, gpt.provider, events().on, {
      braveSearchKey: "",
    });
    expect(gpt.received.map((c) => c.model)).toEqual([
      "gpt-5.4-nano",
      "gpt-5.4-mini",
      "gpt-5.4-mini",
    ]);
  });
});

describe("/research in the chat", () => {
  it("needs a question", () => {
    const session = new Session({
      providers: {
        anthropic: fakeProvider("anthropic", ANTHROPIC_MODELS).provider,
        openai: fakeProvider("openai", OPENAI_MODELS).provider,
      },
    });
    expect(runCommand(session, "/research")).toEqual({
      output: "Use /research <question>.",
    });
    expect(runCommand(session, `/research ${QUESTION}`)).toEqual({
      output: "",
      research: QUESTION,
    });
  });

  it("shows the steps, streams the answer and counts every call in /cost", async () => {
    const claude = fakeProvider("anthropic", ANTHROPIC_MODELS, [
      PLAN,
      FACTS,
      ANSWER,
    ]);
    const session = new Session({
      providers: {
        anthropic: claude.provider,
        openai: fakeProvider("openai", OPENAI_MODELS).provider,
      },
    });
    let out = "";
    await runResearch(
      session,
      QUESTION,
      (text) => (out += text),
      { braveSearchKey: "" },
      false,
    );

    expect(out).toContain("… Planning sources (claude-haiku-5-5)…\n");
    expect(out).toContain("US$200 per order [1]");
    expect(session.history).toEqual([]);
    const cost = session.cost();
    expect(cost.models.map((m) => [m.model, m.turns])).toEqual([
      ["claude-haiku-5-5", 1],
      ["claude-sonnet-5-5", 2],
    ]);
    // Haiku 100 in + 20 out; Sonnet 200 in + 40 out, at list prices.
    expect(cost.dollars).toBeCloseTo(
      (100 * 0.1 + 20 * 0.5 + 200 * 2 + 40 * 10) / 1_000_000,
    );
  });
});
