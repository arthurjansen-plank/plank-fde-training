"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";

import { buttonVariants } from "@/components/ui/button";
import {
  chatLink,
  type Conversation,
  summaryOf,
  getConversations,
  getServerConversations,
  remove,
  saveConversations,
  subscribe,
} from "@/lib/conversations";

// The History page's list: every saved conversation, newest first, with a
// link that opens it in /chat and a button that deletes it.
export function HistoryList({
  conversations,
  onDelete,
}: {
  conversations: Conversation[];
  onDelete?: (id: string) => void;
}) {
  if (conversations.length === 0) {
    return (
      <div className="space-y-4 rounded-xl border border-dashed p-8 text-center">
        <p className="text-muted-foreground">No conversations yet.</p>
        <Link href="/chat" className={buttonVariants()}>
          Start a chat
        </Link>
      </div>
    );
  }
  return (
    <ul className="divide-y rounded-xl border">
      {conversations.map((c) => (
        <li key={c.id} className="flex items-center gap-4 px-4 py-3">
          <Link
            href={chatLink(c.id)}
            className="min-w-0 flex-1 hover:underline"
          >
            <span className="block truncate font-medium">{c.title}</span>
            <span className="text-sm text-muted-foreground">
              {summaryOf(c)}
            </span>
          </Link>
          <button
            type="button"
            onClick={() => onDelete?.(c.id)}
            aria-label={`Delete "${c.title}"`}
            className="px-2 text-muted-foreground hover:text-foreground"
          >
            ✕
          </button>
        </li>
      ))}
    </ul>
  );
}

// Reads the saved conversations from this browser's localStorage.
export function History() {
  const conversations = useSyncExternalStore(
    subscribe,
    getConversations,
    getServerConversations,
  );
  return (
    <HistoryList
      conversations={conversations}
      onDelete={(id) => saveConversations(remove(getConversations(), id))}
    />
  );
}
