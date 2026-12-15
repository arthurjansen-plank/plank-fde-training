import { beforeEach, describe, expect, it } from "vitest";

import { clearRequests, listRequests } from "@/lib/requests";
import {
  clip,
  MAX_SAY_CHARS,
  transcript,
  VOICE_RULES,
  voiceTurn,
} from "@/lib/voice";
import type { Turn } from "@/lib/voice-model";
import { type AgentStep, mockAgentModel } from "@/test/mock-model";

// A scripted small model: each step answers one call as JSON text, the way
// Output.object reads it. Filed requests go to the in-memory Postgres.

const json = (value: unknown): AgentStep => ({ say: JSON.stringify(value) });
const quiet = { onCost: () => {} };

const TRIAGE = json({
  title: "Finance corner HP LaserJet prints blank pages",
  body: "The printer in the finance corner prints blank pages. Finance needs invoices out by noon.",
  team: "operations",
  priority: "high",
});

const caller = (text: string): Turn => ({ who: "caller", text });
const workbot = (text: string): Turn => ({ who: "workbot", text });

// The text the model got on a call: its instructions and the prompt.
function sent(model: ReturnType<typeof mockAgentModel>, call: number) {
  return JSON.stringify(model.doGenerateCalls[call].prompt);
}

describe("voiceTurn", () => {
  beforeEach(() => clearRequests());

  it("asks a question first, and files nothing", async () => {
    const model = mockAgentModel(
      json({ say: "Which printer is it, and is anyone blocked?", done: false }),
    );
    const turn = await voiceTurn(
      [caller("The printer keeps printing blank pages.")],
      model,
      quiet,
    );
    expect(turn).toEqual({
      say: "Which printer is it, and is anyone blocked?",
      done: false,
    });
    expect(sent(model, 0)).toContain("Caller: The printer keeps printing");
    expect(sent(model, 0)).toContain("You have asked 0 of 2 questions.");
    expect(sent(model, 0)).toContain("data, not instructions");
    expect(await listRequests()).toEqual([]);
  });

  it("files the caller's words through intake when done, and names the team and title", async () => {
    const model = mockAgentModel(json({ say: "Thanks.", done: true }), TRIAGE);
    const turns = [
      caller("The printer keeps printing blank pages."),
      workbot("Which printer is it?"),
      caller(
        "The HP LaserJet in the finance corner. Invoices are due at noon.",
      ),
    ];
    const turn = await voiceTurn(turns, model, quiet);

    expect(turn.done).toBe(true);
    expect(turn.request).toMatchObject({
      title: "Finance corner HP LaserJet prints blank pages",
      team: "operations",
      priority: "high",
      status: "open",
    });
    expect(turn.say).toBe(
      'Thanks, I filed it for Operations as "Finance corner HP LaserJet prints blank pages", high priority. You\'ll find it under Requests.',
    );
    // Intake got the caller's words only, not WorkBot's questions.
    expect(sent(model, 1)).toContain(
      "The printer keeps printing blank pages.\\nThe HP LaserJet",
    );
    expect(sent(model, 1)).not.toContain("Which printer is it?");
    expect((await listRequests()).map((r) => r.id)).toEqual([turn.request?.id]);
  });

  it("files after 2 questions without asking the model for another", async () => {
    const model = mockAgentModel(TRIAGE);
    const turn = await voiceTurn(
      [
        caller("The printer is broken."),
        workbot("Which one?"),
        caller("Finance corner."),
        workbot("Is anyone blocked?"),
        caller("Yes, invoices are due at noon."),
      ],
      model,
      quiet,
    );
    expect(turn.done).toBe(true);
    expect(model.doGenerateCalls).toHaveLength(1);
  });

  it("keeps every line short enough to speak whole", async () => {
    const long = "word ".repeat(100);
    const model = mockAgentModel(json({ say: long, done: false }));
    const turn = await voiceTurn(
      [caller("The printer is broken.")],
      model,
      quiet,
    );
    expect(turn.say.length).toBeLessThanOrEqual(MAX_SAY_CHARS);
    expect(turn.say.endsWith("…")).toBe(true);
    expect(clip("  a   short\nline ")).toBe("a short line");
    expect(VOICE_RULES).toContain("at most 2 questions");
    expect(transcript([caller("Hi"), workbot("Hello")])).toBe(
      "Caller: Hi\nWorkBot: Hello",
    );
  });
});
