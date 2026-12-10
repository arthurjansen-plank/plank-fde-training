import type { Metadata } from "next";

import { Chat } from "@/components/chat";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = {
  title: "Chat",
  description: "Ask WorkBot about policies and requests, and watch it work.",
};

// The web chat. The page is static; the conversation runs in the browser
// and streams from /api/chat.
export default function ChatPage() {
  return (
    <div className="flex h-dvh flex-col">
      <SiteHeader />
      <main className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col px-6 pb-6">
        <Chat id="chat" />
      </main>
    </div>
  );
}
