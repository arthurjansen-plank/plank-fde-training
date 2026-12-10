"use client";

import type { UIMessage } from "ai";
import { io } from "next/cache";
import { useSearchParams } from "next/navigation";
import { use, useCallback, useState, useSyncExternalStore } from "react";

import { Chat } from "@/components/chat";
import { Button } from "@/components/ui/button";
import {
  getConversations,
  followOpened,
  getServerConversations,
  OPEN_PARAM,
  remove,
  saveConversations,
  subscribe,
  upsert,
} from "@/lib/conversations";

// The web chat with its history: the open conversation, and the saved ones
// in a sidebar (on a phone, a select and a New chat button). A new chat gets
// a random id; render this inside <Suspense> so the build doesn't bake one id
// into the page.
export function Conversations() {
  // io() holds this back while the page prerenders; in the browser and at
  // request time it resolves at once.
  use(io());
  // /chat?c=<id>, from the History page, opens that conversation.
  const opened = useSearchParams().get(OPEN_PARAM);
  const [state, setState] = useState(() => ({
    seen: opened,
    activeId: opened ?? crypto.randomUUID(),
  }));
  // Back or forward to another ?c= while /chat stays mounted: follow it.
  const next = followOpened(state, opened);
  if (next !== state) setState(next);
  const activeId = next.activeId;
  const setActiveId = useCallback(
    (id: string) => setState((s) => ({ ...s, activeId: id })),
    [],
  );
  const conversations = useSyncExternalStore(
    subscribe,
    getConversations,
    getServerConversations,
  );
  const active = conversations.find((c) => c.id === activeId);

  const save = useCallback(
    (messages: UIMessage[]) => {
      const list = getConversations();
      const stored = list.find((c) => c.id === activeId);
      // Opening a conversation re-reports its messages: nothing to save.
      if (
        stored &&
        JSON.stringify(stored.messages) === JSON.stringify(messages)
      ) {
        return;
      }
      saveConversations(upsert(list, activeId, messages));
    },
    [activeId],
  );

  function newChat() {
    setActiveId(crypto.randomUUID());
  }

  function deleteChat(id: string) {
    saveConversations(remove(getConversations(), id));
    if (id === activeId) newChat();
  }

  return (
    <div className="flex min-h-0 flex-1 gap-6">
      <aside className="hidden w-60 shrink-0 flex-col gap-1 border-r py-6 pr-4 md:flex">
        <Button onClick={newChat} className="mb-3">
          ＋ New chat
        </Button>
        <p className="px-2 pb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Conversations
        </p>
        <nav
          aria-label="Conversations"
          className="flex flex-col gap-1 overflow-y-auto"
        >
          {conversations.length === 0 && (
            <p className="px-2 text-sm text-muted-foreground">None yet.</p>
          )}
          {conversations.map((c) => (
            <div
              key={c.id}
              className={`group flex items-center rounded-lg text-sm ${c.id === activeId ? "border bg-background font-medium" : "hover:bg-muted"}`}
            >
              <button
                type="button"
                onClick={() => setActiveId(c.id)}
                aria-current={c.id === activeId ? "true" : undefined}
                className="min-w-0 flex-1 truncate px-2 py-2 text-left"
              >
                {c.title}
              </button>
              <button
                type="button"
                onClick={() => deleteChat(c.id)}
                aria-label={`Delete "${c.title}"`}
                className="px-2 text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-foreground focus:opacity-100"
              >
                ✕
              </button>
            </div>
          ))}
        </nav>
      </aside>

      <section className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex gap-2 pt-4 md:hidden">
          <select
            aria-label="Conversation"
            value={active ? activeId : ""}
            onChange={(event) => {
              if (event.target.value) setActiveId(event.target.value);
            }}
            className="h-8 min-w-0 flex-1 rounded-lg border bg-background px-2 text-sm"
          >
            <option value="">New chat</option>
            {conversations.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
          {active && (
            <Button
              variant="outline"
              onClick={() => deleteChat(active.id)}
              aria-label={`Delete "${active.title}"`}
            >
              Delete
            </Button>
          )}
          <Button onClick={newChat} aria-label="New chat">
            ＋
          </Button>
        </div>
        <Chat
          key={activeId}
          id={activeId}
          initialMessages={active?.messages}
          onMessages={save}
        />
      </section>
    </div>
  );
}
