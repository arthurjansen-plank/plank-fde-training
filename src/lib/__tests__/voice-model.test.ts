import { describe, expect, it } from "vitest";

import { IDLE, next, type Voice, type VoiceEvent } from "@/lib/voice-model";

// The call's rules alone: each test plays a list of events through the
// reducer, the way the /voice page does.
const play = (events: VoiceEvent[], from: Voice = IDLE): Voice =>
  events.reduce(next, from);

const speaking: Voice = {
  state: "speaking",
  turns: [
    { who: "caller", text: "The printer is jammed." },
    { who: "workbot", text: "Which floor is it on?" },
  ],
  interim: "",
};

describe("the voice call", () => {
  it("goes through a full turn: listen, think, speak, listen again", () => {
    let voice = next(IDLE, { type: "start" });
    expect(voice.state).toBe("listening");

    voice = next(voice, { type: "heard", text: "The printer", final: false });
    expect(voice).toMatchObject({ state: "listening", interim: "The printer" });

    voice = next(voice, {
      type: "heard",
      text: " The printer is jammed. ",
      final: true,
    });
    expect(voice).toEqual({
      state: "thinking",
      turns: [{ who: "caller", text: "The printer is jammed." }],
      interim: "",
    });

    voice = next(voice, { type: "reply", text: "Which floor is it on?" });
    expect(voice.state).toBe("speaking");
    expect(voice.turns.at(-1)).toEqual({
      who: "workbot",
      text: "Which floor is it on?",
    });

    voice = next(voice, { type: "spoken" });
    expect(voice.state).toBe("listening");

    voice = next(voice, { type: "stop" });
    expect(voice).toMatchObject({ state: "idle", interim: "" });
    expect(voice.turns).toHaveLength(2);
  });

  it("stops speaking and listens when the caller cuts in", () => {
    const cut = next(speaking, {
      type: "heard",
      text: "the third",
      final: false,
    });
    expect(cut).toEqual({
      ...speaking,
      state: "listening",
      interim: "the third",
    });

    // A final result while speaking is a whole interruption: the caller's turn.
    const whole = next(speaking, {
      type: "heard",
      text: "The third floor.",
      final: true,
    });
    expect(whole.state).toBe("thinking");
    expect(whole.turns.at(-1)).toEqual({
      who: "caller",
      text: "The third floor.",
    });
  });

  it("ignores what it hears while idle or thinking, and events out of turn", () => {
    const heard: VoiceEvent = { type: "heard", text: "hello", final: true };
    expect(next(IDLE, heard)).toBe(IDLE);

    const thinking = play([
      { type: "start" },
      { type: "heard", text: "The printer is jammed.", final: true },
    ]);
    expect(next(thinking, heard)).toBe(thinking);
    expect(next(thinking, { type: "spoken" })).toBe(thinking);

    // A reply that comes after the caller hung up is dropped.
    const hungUp = next(thinking, { type: "stop" });
    expect(next(hungUp, { type: "reply", text: "Too late." })).toBe(hungUp);

    // An empty final result, start during a call, and a stray reply.
    const listening = next(IDLE, { type: "start" });
    expect(
      next(listening, { type: "heard", text: "  ", final: true }).state,
    ).toBe("listening");
    expect(next(listening, { type: "start" })).toBe(listening);
    expect(next(listening, { type: "reply", text: "Hi" })).toBe(listening);
  });
});
