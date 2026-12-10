import type { UIMessage } from "ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  getConversations,
  getServerConversations,
  chatLink,
  followOpened,
  remove,
  summaryOf,
  saveConversations,
  STORAGE_KEY,
  subscribe,
  TITLE_LENGTH,
  titleOf,
  upsert,
} from "./conversations";

// A localStorage in memory, as the browser has.
function memoryStorage(): Storage {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    key: (index) => [...items.keys()][index] ?? null,
    removeItem: (key) => void items.delete(key),
    setItem: (key, value) => void items.set(key, String(value)),
  };
}

const ask = (id: string, text: string): UIMessage => ({
  id,
  role: "user",
  parts: [{ type: "text", text }],
});
const reply = (id: string, text: string): UIMessage => ({
  id,
  role: "assistant",
  parts: [{ type: "text", text }],
});

beforeEach(() => {
  vi.stubGlobal("localStorage", memoryStorage());
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the store", () => {
  it("starts empty, on the server and in a new browser", () => {
    expect(getServerConversations()).toEqual([]);
    expect(getConversations()).toEqual([]);
  });

  it("keeps what was saved, in localStorage, and tells subscribers", () => {
    const listener = vi.fn();
    const unsubscribe = subscribe(listener);
    const list = upsert([], "c1", [ask("m1", "Hi")], 1);
    saveConversations(list);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(getConversations()).toEqual(list);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "")).toEqual(list);

    unsubscribe();
    saveConversations([]);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("returns the same array until the stored list changes", () => {
    saveConversations(upsert([], "c1", [ask("m1", "Hi")], 1));
    const first = getConversations();
    expect(getConversations()).toBe(first);
    saveConversations(upsert(first, "c2", [ask("m2", "Hello")], 2));
    expect(getConversations()).not.toBe(first);
  });

  it("treats unreadable data as no conversations", () => {
    localStorage.setItem(STORAGE_KEY, "{not json");
    expect(getConversations()).toEqual([]);
    localStorage.setItem(STORAGE_KEY, '{"not":"a list"}');
    expect(getConversations()).toEqual([]);
  });
});

describe("upsert", () => {
  it("titles a conversation by its first question and moves it to the front", () => {
    let list = upsert([], "c1", [ask("m1", "How much can I refund?")], 1);
    list = upsert(list, "c2", [ask("m2", "What is 1234 * 5678?")], 2);
    expect(list.map((c) => c.id)).toEqual(["c2", "c1"]);

    list = upsert(
      list,
      "c1",
      [
        ask("m1", "How much can I refund?"),
        reply("m3", "US$200."),
        ask("m4", "And a team lead?"),
      ],
      3,
    );
    expect(list.map((c) => c.id)).toEqual(["c1", "c2"]);
    expect(list[0]).toMatchObject({
      title: "How much can I refund?",
      updatedAt: 3,
    });
    expect(list[0].messages).toHaveLength(3);
  });

  it("removes a conversation", () => {
    const list = upsert(upsert([], "c1", [], 1), "c2", [], 2);
    expect(remove(list, "c1").map((c) => c.id)).toEqual(["c2"]);
  });
});

describe("titleOf", () => {
  it("uses the first question on one line, cut to the title length", () => {
    expect(titleOf([ask("m1", "  Laptop\n request   steps ")])).toBe(
      "Laptop request steps",
    );
    const long = titleOf([ask("m1", "word ".repeat(40))]);
    expect(long.length).toBeLessThanOrEqual(TITLE_LENGTH);
    expect(long.endsWith("…")).toBe(true);
    expect(titleOf([])).toBe("New chat");
  });
});

describe("summaryOf and chatLink", () => {
  it("says the day and the message count, and links to /chat", () => {
    const one = upsert(
      [],
      "c 1",
      [ask("m1", "Hi")],
      Date.UTC(2026, 11, 10, 12),
    )[0];
    expect(summaryOf(one)).toBe("Dec 10 · 1 message");
    const two = { ...one, messages: [...one.messages, reply("m2", "Hello")] };
    expect(summaryOf(two)).toBe("Dec 10 · 2 messages");
    expect(chatLink("c 1")).toBe("/chat?c=c%201");
  });
});

describe("followOpened", () => {
  it("opens a new ?c=, and otherwise keeps the open conversation", () => {
    const start = { seen: "a", activeId: "a" };
    // The sidebar picked b; the URL still says a: b stays open.
    const picked = { ...start, activeId: "b" };
    expect(followOpened(picked, "a")).toBe(picked);
    // Back or forward to ?c=c opens c.
    expect(followOpened(picked, "c")).toEqual({ seen: "c", activeId: "c" });
    // The param went away: keep what is open.
    expect(followOpened(picked, null)).toEqual({ seen: null, activeId: "b" });
  });
});
