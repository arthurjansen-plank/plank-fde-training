import type { Metadata } from "next";
import { Suspense } from "react";

import { Conversations } from "@/components/conversations";
import { SiteHeader } from "@/components/site-header";
import { customer } from "@/lib/customer";

export const metadata: Metadata = {
  title: "Chat",
  description: `Ask ${customer.assistant} about policies and requests, and watch it work.`,
};

// The web chat. The page is prerendered with a placeholder; the conversations
// live in the browser and the replies stream from /api/chat.
export default function ChatPage() {
  return (
    <div className="flex h-dvh flex-col">
      <SiteHeader />
      <main className="mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col px-6 pb-6">
        <Suspense
          fallback={
            <p className="m-auto text-muted-foreground">Loading the chat…</p>
          }
        >
          <Conversations assistant={customer.assistant} />
        </Suspense>
      </main>
    </div>
  );
}
