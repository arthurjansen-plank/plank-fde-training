// The rules of a voice call, apart from any microphone or speaker: 4 states,
// 5 events and one pure reducer, next(voice, event). The /voice page holds
// it with useReducer and runs the side effects (listen, ask, speak) when
// the state changes, so every rule here is tested without a browser.
//
//   idle ──start──▶ listening ──heard (final)──▶ thinking ──reply──▶ speaking
//                      ▲                                               │
//                      └──────────────── spoken, or heard (cut in) ────┘
//
// stop ends the call from any state. A heard while idle (no call) or while
// thinking (the line is waiting for WorkBot's reply) changes nothing.

export const VOICE_STATES = [
  "idle",
  "listening",
  "thinking",
  "speaking",
] as const;
export type VoiceState = (typeof VOICE_STATES)[number];

export type Turn = { who: "caller" | "workbot"; text: string };

export type Voice = {
  state: VoiceState;
  // The conversation so far, oldest first.
  turns: Turn[];
  // What the caller is saying right now, before the recognizer is sure.
  interim: string;
};

export type VoiceEvent =
  | { type: "start" }
  | { type: "stop" }
  // The recognizer's latest result: final when it is sure of the words.
  | { type: "heard"; text: string; final: boolean }
  // WorkBot's next line, from /api/voice.
  | { type: "reply"; text: string }
  // The speaker finished saying the last line.
  | { type: "spoken" };

export const IDLE: Voice = { state: "idle", turns: [], interim: "" };

export function next(voice: Voice, event: VoiceEvent): Voice {
  switch (event.type) {
    case "start":
      // A new call starts with an empty transcript.
      return voice.state === "idle" ? { ...IDLE, state: "listening" } : voice;

    case "stop":
      // The transcript stays on screen after the call.
      return { ...voice, state: "idle", interim: "" };

    case "heard": {
      // The interruption: the caller speaks while WorkBot is speaking. The
      // line stops speaking (the page cancels the speech when the state
      // leaves speaking) and hears the words as it would while listening.
      if (voice.state === "speaking") {
        return next({ ...voice, state: "listening" }, event);
      }
      if (voice.state !== "listening") return voice;
      const text = event.text.trim();
      if (!event.final) return { ...voice, interim: text };
      if (!text) return { ...voice, interim: "" };
      return {
        state: "thinking",
        turns: [...voice.turns, { who: "caller", text }],
        interim: "",
      };
    }

    case "reply":
      // Only the reply the line is waiting for; one that arrives after the
      // caller hung up is dropped.
      if (voice.state !== "thinking") return voice;
      return {
        ...voice,
        state: "speaking",
        turns: [...voice.turns, { who: "workbot", text: event.text }],
      };

    case "spoken":
      return voice.state === "speaking"
        ? { ...voice, state: "listening" }
        : voice;
  }
}

// The status pill's words for each state; an idle line with a transcript is
// a call that ended.
export function statusLabel(voice: Voice): string {
  switch (voice.state) {
    case "idle":
      return voice.turns.length > 0 ? "Call ended" : "Ready";
    case "listening":
      return "Listening";
    case "thinking":
      return "Thinking…";
    case "speaking":
      return "Speaking";
  }
}

const words = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .join(" ");

// Is what the microphone heard WorkBot's own voice, out of the speakers?
// Without headphones the recognizer can hear the line being spoken; words
// that are a run of that line are an echo, not the caller cutting in.
export function isEcho(heard: string, line: string): boolean {
  const said = words(heard);
  return said.length > 0 && ` ${words(line)} `.includes(` ${said} `);
}
