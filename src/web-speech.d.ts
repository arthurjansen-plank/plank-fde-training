// The few parts of the Web Speech API's SpeechRecognition the voice line
// uses (src/components/voice-line.tsx). TypeScript's DOM types don't have
// it, and Chrome names it webkitSpeechRecognition. This file has no import
// or export, so its declarations are global and add to Window.

interface SpeechRecognitionResultEvent {
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionResultEvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  start(): void;
  abort(): void;
}

type SpeechRecognitionClass = new () => SpeechRecognitionLike;

interface Window {
  SpeechRecognition?: SpeechRecognitionClass;
  webkitSpeechRecognition?: SpeechRecognitionClass;
}
