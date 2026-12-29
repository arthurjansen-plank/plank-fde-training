"use client";

import Link from "next/link";
import {
  type FormEvent,
  useCallback,
  useEffect,
  useReducer,
  useRef,
  useState,
} from "react";

import { PriorityBadge, StatusBadge } from "@/components/request-badges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { type WorkRequest } from "@/lib/request-model";
import { cn } from "@/lib/utils";
import {
  IDLE,
  isEcho,
  next,
  statusLabel,
  type Turn,
  type VoiceState,
} from "@/lib/voice-model";

// The voice line on /voice. The call's rules live in a pure reducer
// (src/lib/voice-model.ts); this component runs the side effects when the
// state changes: listen from the start, post the turns to /api/voice while
// thinking, and speak WorkBot's line while speaking. When the caller cuts
// in, the state leaves speaking, and the effect's cleanup cancels the speech.
//
// Speech sits behind 2 small interfaces, filled here by the browser's Web
// Speech API. A hosted provider can fill either one instead: Deepgram's
// WebSocket, fed by MediaRecorder, is a Listener; Cartesia or ElevenLabs
// streaming, queued on the Web Audio API, is a Speaker.

export type Listener = {
  // on gets the latest result's text, and whether the recognizer is sure.
  // onError gets the reason when listening can't go on (mic refused).
  start(
    on: (text: string, final: boolean) => void,
    onError?: (reason: string) => void,
  ): void;
  stop(): void;
};

export type Speaker = {
  // Resolves when the line has been said, or was cut off.
  speak(text: string): Promise<void>;
  stop(): void;
};

// SpeechRecognition's types are in src/web-speech.d.ts.
function recognitionClass(): SpeechRecognitionClass | undefined {
  return window.SpeechRecognition ?? window.webkitSpeechRecognition;
}

// The errors after which listening can't go on: the microphone refused or
// missing, or (network) Chrome's recognition service out of reach, where
// starting again would only fail again.
const FATAL = new Set([
  "not-allowed",
  "service-not-allowed",
  "audio-capture",
  "network",
]);

// The browser's speech recognition, or undefined when it has none. Chrome
// ends a continuous recognition on its own after a while, so it starts
// again on end until the call stops.
export function webSpeechListener(): Listener | undefined {
  const Recognition = recognitionClass();
  if (!Recognition) return undefined;
  let recognition: SpeechRecognitionLike | undefined;
  let on = false;
  return {
    start(callback, onError) {
      on = true;
      const r = new Recognition();
      r.continuous = true;
      r.interimResults = true;
      r.lang = window.navigator.language || "en-US";
      r.onresult = (event) => {
        const result = event.results[event.results.length - 1];
        if (result) callback(result[0].transcript, result.isFinal);
      };
      r.onerror = (event) => {
        if (FATAL.has(event.error)) {
          on = false;
          onError?.(event.error);
        }
      };
      r.onend = () => {
        if (!on) return;
        try {
          r.start();
        } catch {
          // Already starting again.
        }
      };
      recognition = r;
      r.start();
    },
    stop() {
      on = false;
      recognition?.abort();
      recognition = undefined;
    },
  };
}

// The browser's speech synthesis, or undefined when it has none.
export function webSpeechSpeaker(): Speaker | undefined {
  // Typed as always there, but missing in some browsers and webviews.
  const synth: SpeechSynthesis | undefined = window.speechSynthesis;
  if (!synth) return undefined;
  return {
    speak(text) {
      return new Promise((resolve) => {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = window.navigator.language || "en-US";
        // An utterance cut off by stop() ends with an "interrupted" error.
        utterance.onend = () => resolve();
        utterance.onerror = () => resolve();
        synth.cancel();
        synth.speak(utterance);
      });
    },
    stop() {
      synth.cancel();
    },
  };
}

type VoiceAnswer =
  { say: string; done: boolean; request?: WorkRequest } | { error: string };

// One turn of the call: the next line from /api/voice, or what went wrong.
async function ask(
  turns: Turn[],
  signal: AbortSignal,
  assistant: string,
): Promise<VoiceAnswer> {
  const res = await fetch("/api/voice", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ turns }),
    signal,
  });
  const body: unknown = await res.json().catch(() => ({}));
  if (res.ok) return body as VoiceAnswer;
  if (res.status === 429) {
    return {
      error: `${assistant} has had a lot of calls from you. Try again in a minute.`,
    };
  }
  return {
    error: `${assistant} could not answer. Try again, or file it on the requests page.`,
  };
}

export function VoiceLine({
  assistant,
  teamLabels,
  makeListener = webSpeechListener,
  makeSpeaker = webSpeechSpeaker,
}: {
  // The customer's name for the assistant, and its teams' names by id, from the page.
  assistant: string;
  teamLabels: Record<string, string>;
  makeListener?: () => Listener | undefined;
  makeSpeaker?: () => Speaker | undefined;
}) {
  const [voice, dispatch] = useReducer(next, IDLE);
  const [filed, setFiled] = useState<WorkRequest>();
  const [error, setError] = useState<string>();
  const [micOff, setMicOff] = useState(false);
  const [typed, setTyped] = useState("");

  const listener = useRef<Listener | undefined>(undefined);
  const speaker = useRef<Speaker | undefined>(undefined);
  // The call as the recognizer's callback last saw it, for the echo check.
  const current = useRef(voice);
  // The request is filed: end the call once its line has been said.
  const ending = useRef(false);

  useEffect(() => {
    current.current = voice;
  }, [voice]);

  // Stable, so the waveform's effect doesn't reopen the microphone on every
  // render (each recognizer result renders the line again).
  const refuse = useCallback(() => setMicOff(true), []);

  const end = useCallback(() => {
    listener.current?.stop();
    speaker.current?.stop();
    dispatch({ type: "stop" });
  }, []);

  // Stop listening and speaking when the page goes away.
  useEffect(() => end, [end]);

  function start(withMicrophone: boolean) {
    setFiled(undefined);
    setError(undefined);
    ending.current = false;
    speaker.current ??= makeSpeaker();
    dispatch({ type: "start" });
    if (!withMicrophone) return;
    listener.current ??= makeListener();
    if (!listener.current) {
      setMicOff(true);
      return;
    }
    listener.current.start((text, final) => {
      const now = current.current;
      // After the request is filed, the closing line isn't cut off.
      if (ending.current) return;
      // WorkBot's own voice out of the speakers is not the caller.
      if (
        now.state === "speaking" &&
        isEcho(text, now.turns.at(-1)?.text ?? "")
      )
        return;
      dispatch({ type: "heard", text, final });
    }, refuse);
  }

  // Thinking: ask /api/voice for WorkBot's next line. Leaving thinking (the
  // caller hung up) aborts the request.
  useEffect(() => {
    if (voice.state !== "thinking") return;
    const controller = new AbortController();
    ask(voice.turns, controller.signal, assistant)
      .then((answer) => {
        if ("error" in answer) {
          setError(answer.error);
          end();
          return;
        }
        if (answer.request) {
          setFiled(answer.request);
          ending.current = true;
        }
        dispatch({ type: "reply", text: answer.say });
      })
      .catch(() => {
        // Aborted: the call ended while WorkBot was thinking.
      });
    return () => controller.abort();
  }, [voice.state, voice.turns, end, assistant]);

  // Speaking: say the last line, then listen again, or end the call once the
  // request is filed. Leaving speaking early (the caller cut in) runs the
  // cleanup, which cancels the speech.
  useEffect(() => {
    if (voice.state !== "speaking") return;
    const line = voice.turns.at(-1)?.text ?? "";
    const said = speaker.current?.speak(line) ?? Promise.resolve();
    let live = true;
    void said.then(() => {
      if (!live) return;
      if (ending.current) end();
      else dispatch({ type: "spoken" });
    });
    return () => {
      live = false;
      speaker.current?.stop();
    };
  }, [voice.state, voice.turns, end]);

  function send(event: FormEvent) {
    event.preventDefault();
    const text = typed.trim();
    if (!text || ending.current) return;
    if (voice.state === "idle") start(false);
    dispatch({ type: "heard", text, final: true });
    setTyped("");
  }

  const live = voice.state !== "idle";

  return (
    <div className="space-y-4">
      <section
        aria-label="Call"
        className="space-y-4 rounded-xl border bg-card p-5 shadow-sm"
      >
        <div className="flex items-center justify-between gap-4">
          <StatusPill state={voice.state} label={statusLabel(voice)} />
          {/* 2 keys: one button morphing into the other would animate its colour. */}
          {live ? (
            <Button key="end" variant="destructive" onClick={end}>
              End the call
            </Button>
          ) : (
            <Button key="start" onClick={() => start(true)}>
              Start the call
            </Button>
          )}
        </div>
        <Waveform state={voice.state} onRefused={refuse} />
        {micOff && (
          <p className="text-sm text-muted-foreground">
            No microphone or speech recognition here: type what you would say
            below, and {assistant} answers the same way.
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Transcript
          assistant={assistant}
          turns={voice.turns}
          interim={voice.interim}
        />
      </section>

      {filed && <FiledCard request={filed} teamLabels={teamLabels} />}

      <form onSubmit={send} className="flex gap-2">
        <input
          aria-label="Type what you would say"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          maxLength={1000}
          placeholder="No microphone? Type here instead…"
          className="h-9 flex-1 rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        />
        <Button
          type="submit"
          variant="outline"
          disabled={voice.state === "thinking" || !typed.trim()}
        >
          Send
        </Button>
      </form>
    </div>
  );
}

const PILL: Record<VoiceState, string> = {
  idle: "bg-muted text-muted-foreground",
  listening: "bg-green-100 text-green-800",
  thinking: "bg-amber-100 text-amber-800",
  speaking: "bg-blue-100 text-blue-800",
};
const DOT: Record<VoiceState, string> = {
  idle: "bg-muted-foreground/60",
  listening: "bg-green-600",
  thinking: "bg-amber-500 animate-pulse",
  speaking: "bg-blue-600",
};

function StatusPill({ state, label }: { state: VoiceState; label: string }) {
  return (
    <span
      role="status"
      data-state={state}
      className={cn(
        "inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-medium",
        PILL[state],
      )}
    >
      <span className={cn("size-2 rounded-full", DOT[state])} aria-hidden />
      {label}
    </span>
  );
}

const WAVE_COLOR: Record<VoiceState, string> = {
  idle: "#d4d4d8",
  listening: "#16a34a",
  thinking: "#d4d4d8",
  speaking: "#60a5fa",
};
const BARS = 56;

// The microphone's level as bars, drawn from an AnalyserNode while a call is
// on. Refused or missing microphone: flat bars, and onRefused.
function Waveform({
  state,
  onRefused,
}: {
  state: VoiceState;
  onRefused: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const colour = useRef(WAVE_COLOR[state]);
  const on = state !== "idle";

  useEffect(() => {
    colour.current = WAVE_COLOR[state];
  }, [state]);

  useEffect(() => {
    const draw = (levels: (i: number) => number) => {
      const c = canvas.current;
      const g = c?.getContext("2d");
      if (!c || !g) return;
      g.clearRect(0, 0, c.width, c.height);
      g.fillStyle = colour.current;
      const step = c.width / BARS;
      for (let i = 0; i < BARS; i += 1) {
        const h = Math.max(4, levels(i) * c.height);
        g.fillRect(i * step + 1, (c.height - h) / 2, step - 3, h);
      }
    };
    if (!on) {
      draw(() => 0);
      return;
    }

    let frame = 0;
    let stream: MediaStream | undefined;
    let audio: AudioContext | undefined;
    let stopped = false;
    // No mediaDevices outside a secure context (http on another machine).
    const devices: MediaDevices | undefined = window.navigator.mediaDevices;
    if (!devices) {
      onRefused();
      return;
    }
    devices
      .getUserMedia({ audio: true })
      .then((s) => {
        if (stopped) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        audio = new AudioContext();
        const analyser = audio.createAnalyser();
        analyser.fftSize = 256;
        audio.createMediaStreamSource(s).connect(analyser);
        const samples = new Uint8Array(analyser.fftSize);
        const tick = () => {
          analyser.getByteTimeDomainData(samples);
          const chunk = Math.floor(samples.length / BARS);
          draw((i) => {
            let peak = 0;
            for (let j = i * chunk; j < (i + 1) * chunk; j += 1) {
              peak = Math.max(peak, Math.abs(samples[j] - 128) / 128);
            }
            return Math.min(1, peak * 2.5);
          });
          frame = window.requestAnimationFrame(tick);
        };
        tick();
      })
      .catch(() => {
        draw(() => 0);
        onRefused();
      });
    return () => {
      stopped = true;
      window.cancelAnimationFrame(frame);
      stream?.getTracks().forEach((t) => t.stop());
      void audio?.close();
    };
  }, [on, onRefused]);

  return (
    <canvas
      ref={canvas}
      width={480}
      height={56}
      data-wave={state}
      aria-hidden
      className="h-14 w-full max-w-md"
    />
  );
}

function Transcript({
  assistant,
  turns,
  interim,
}: {
  assistant: string;
  turns: Turn[];
  interim: string;
}) {
  if (turns.length === 0 && !interim) {
    return (
      <p className="text-sm text-muted-foreground">
        Start the call and say what happened. {assistant} asks a question or
        two, then files a request for the right team. You can cut in at any
        time.
      </p>
    );
  }
  return (
    <ol aria-label="Transcript" className="flex flex-col gap-2.5 text-sm">
      {turns.map((turn, i) => (
        <li
          key={i}
          data-who={turn.who}
          className={cn(
            "max-w-[75%] rounded-2xl px-3.5 py-2.5 leading-relaxed",
            turn.who === "caller"
              ? "self-end rounded-br-sm bg-primary text-primary-foreground"
              : "self-start rounded-bl-sm bg-muted",
          )}
        >
          <span className="block text-[11px] opacity-60">
            {turn.who === "caller" ? "You" : assistant}
          </span>
          {turn.text}
        </li>
      ))}
      {interim && (
        <li
          data-who="interim"
          className="max-w-[75%] self-end rounded-2xl border border-dashed px-3.5 py-2.5 text-muted-foreground"
        >
          <span className="block text-[11px] opacity-60">
            You, still speaking…
          </span>
          {interim}
        </li>
      )}
    </ol>
  );
}

function FiledCard({
  request,
  teamLabels,
}: {
  request: WorkRequest;
  teamLabels: Record<string, string>;
}) {
  return (
    <div
      aria-label="Filed request"
      className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-green-200 bg-green-50 p-4 dark:border-green-900 dark:bg-green-950"
    >
      <div className="space-y-2">
        <p className="font-semibold">{request.title}</p>
        <div className="flex flex-wrap gap-2">
          <Badge variant="outline">
            {teamLabels[request.team] ?? request.team}
          </Badge>
          <PriorityBadge priority={request.priority} />
          <StatusBadge status={request.status} />
        </div>
      </div>
      <Link
        href={`/requests/${request.id}`}
        className="text-sm font-medium text-green-800 hover:underline dark:text-green-300"
      >
        Open the request →
      </Link>
    </div>
  );
}
