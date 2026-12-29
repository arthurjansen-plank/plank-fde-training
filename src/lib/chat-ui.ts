import type { DynamicToolUIPart, ToolUIPart } from "ai";

// The web chat's small rules, apart from React so tests can check them:
// how a tool call is labeled, when Enter sends, and when to follow the stream.

// What the chat says when no model on the chat's route answers (an outage).
export const MODEL_UNREACHABLE =
  "The assistant cannot reach its model right now. Try again in a minute.";

export type ToolState = (ToolUIPart | DynamicToolUIPart)["state"];

// What each tool is doing, as a person would say it.
const DOING: Record<string, string> = {
  find: "Searching the knowledge base",
  ls: "Listing documents",
  cat: "Reading a document",
  grep: "Looking for an exact phrase",
  calculator: "Calculating",
  read_url: "Reading page",
  web_search: "Searching the web",
  save_note: "Saving note",
};

// The label on a tool call: what it does while it runs, then how it ended.
export function toolLabel(name: string, state: ToolState): string {
  const doing = DOING[name] ?? `Running ${name}`;
  switch (state) {
    case "input-streaming":
      return `${doing}…`;
    case "input-available":
    case "approval-requested":
    case "approval-responded":
      return `${doing}…`;
    case "output-available":
      return "Done";
    case "output-error":
      return "Failed";
    case "output-denied":
      return "Not run";
  }
}

export function isRunning(state: ToolState): boolean {
  return state === "input-streaming" || state === "input-available";
}

// Enter sends; Shift+Enter makes a new line; Enter while an input method is
// composing a character (Japanese, Chinese) only finishes the character.
export function shouldSend(key: {
  key: string;
  shiftKey: boolean;
  isComposing: boolean;
}): boolean {
  return key.key === "Enter" && !key.shiftKey && !key.isComposing;
}

// How close to the bottom (px) still counts as "at the bottom", so the list
// keeps following the stream; scrolling further up stops it.
export const FOLLOW_MARGIN = 48;

export function isNearBottom(box: {
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
}): boolean {
  return box.scrollHeight - box.scrollTop - box.clientHeight <= FOLLOW_MARGIN;
}

// A tool's input or output as text for the details panel.
export function formatValue(value: unknown): string {
  if (value === undefined) return "";
  if (typeof value === "string") return value;
  // JSON throws on a circular object or a bigint, and gives undefined for a
  // function or a symbol: show those as String() writes them.
  try {
    return JSON.stringify(value, null, 2) ?? String(value);
  } catch {
    try {
      return String(value);
    } catch {
      // An object without a prototype has no toString of its own.
      return Object.prototype.toString.call(value);
    }
  }
}
