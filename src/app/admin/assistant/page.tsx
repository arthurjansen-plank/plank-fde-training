import type { Metadata } from "next";

import { Chat } from "@/components/chat";

export const metadata: Metadata = {
  title: "Assistant",
};

// The id of the console's conversation: apart from the public /chat, which
// keeps its own conversations in the browser.
const CONSOLE_CHAT_ID = "admin-assistant";

// WorkBot in the admin console: the same Chat and /api/chat as the public
// page, in a panel of fixed height.
export default function AdminAssistantPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">Assistant</h1>
        <p className="text-muted-foreground">
          WorkBot with the same tools as the chat. This conversation stays in
          the console.
        </p>
      </div>

      <div className="flex h-[36rem] flex-col rounded-xl border px-4 pb-4">
        <Chat id={CONSOLE_CHAT_ID} />
      </div>
    </div>
  );
}
