import { isTextUIPart, type UIMessage } from "ai";

// The web chat's conversations, kept in the browser's localStorage, so a
// reload keeps them. React reads them through useSyncExternalStore:
// subscribe() and getConversations() are its two halves. Nothing here runs on
// the server; there, the list is empty.

export type Conversation = {
  id: string;
  title: string;
  updatedAt: number;
  messages: UIMessage[];
};

export const STORAGE_KEY = "workbot.conversations";
export const TITLE_LENGTH = 60;
const NO_CONVERSATIONS: Conversation[] = [];

function storage(): Storage | undefined {
  return typeof localStorage === "undefined" ? undefined : localStorage;
}

// --- the store ---------------------------------------------------------------

const listeners = new Set<() => void>();
let cached: { raw: string | null; list: Conversation[] } = {
  raw: null,
  list: NO_CONVERSATIONS,
};

// Calls back when the list changes: in this tab (saveConversations) or in
// another one (the storage event).
export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) listener();
  };
  globalThis.addEventListener?.("storage", onStorage);
  return () => {
    listeners.delete(listener);
    globalThis.removeEventListener?.("storage", onStorage);
  };
}

// The list, newest first. The same array until the stored text changes, as
// useSyncExternalStore needs. Unreadable data counts as no conversations.
export function getConversations(): Conversation[] {
  const raw = storage()?.getItem(STORAGE_KEY) ?? null;
  if (raw === cached.raw) return cached.list;
  let list = NO_CONVERSATIONS;
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) list = parsed as Conversation[];
  } catch {
    // Broken JSON: start over rather than break the page.
  }
  cached = { raw, list };
  return list;
}

// What the server renders: no conversations.
export function getServerConversations(): Conversation[] {
  return NO_CONVERSATIONS;
}

export function saveConversations(list: Conversation[]): void {
  storage()?.setItem(STORAGE_KEY, JSON.stringify(list));
  for (const listener of listeners) listener();
}

// --- changes to the list (pure) ----------------------------------------------

// The title: the first question, on one line, cut to TITLE_LENGTH.
export function titleOf(messages: UIMessage[]): string {
  const first = messages.find((m) => m.role === "user");
  const text = (first?.parts.filter(isTextUIPart).map((p) => p.text) ?? [])
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return "New chat";
  return text.length > TITLE_LENGTH
    ? `${text.slice(0, TITLE_LENGTH - 1).trimEnd()}…`
    : text;
}

// Adds or updates a conversation and moves it to the front. Its title comes
// from the first question and never changes after.
export function upsert(
  list: Conversation[],
  id: string,
  messages: UIMessage[],
  now = Date.now(),
): Conversation[] {
  const existing = list.find((c) => c.id === id);
  const title =
    existing && existing.title !== "New chat"
      ? existing.title
      : titleOf(messages);
  return [
    { id, title, updatedAt: now, messages },
    ...list.filter((c) => c.id !== id),
  ];
}

// The line under a title in the history: the day it last changed and how
// many messages it holds, e.g. "Dec 10 · 4 messages".
export function summaryOf(conversation: Conversation): string {
  const day = new Date(conversation.updatedAt).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
  const count = conversation.messages.length;
  return `${day} · ${count} ${count === 1 ? "message" : "messages"}`;
}

// The /chat link that opens a saved conversation.
export const OPEN_PARAM = "c";
export function chatLink(id: string): string {
  return `/chat?${OPEN_PARAM}=${encodeURIComponent(id)}`;
}

// Which conversation is open, given the ?c= the URL had last time (`seen`)
// and has now (`opened`). A new ?c= opens its conversation; otherwise the
// open one stays, so picking one in the sidebar isn't undone.
export function followOpened(
  state: { seen: string | null; activeId: string },
  opened: string | null,
): { seen: string | null; activeId: string } {
  if (opened === state.seen) return state;
  return { seen: opened, activeId: opened ?? state.activeId };
}

export function remove(list: Conversation[], id: string): Conversation[] {
  return list.filter((c) => c.id !== id);
}
