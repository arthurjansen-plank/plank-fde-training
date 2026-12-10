import type { Metadata } from "next";

import { History } from "@/components/history";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = {
  title: "History",
  description: "Your past conversations with WorkBot, kept in this browser.",
};

// Every past conversation of the web chat. They live in this browser's
// localStorage, so the page is prerendered empty and fills in the browser.
export default function HistoryPage() {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-6 py-8">
        <div className="space-y-1">
          <h1 className="text-3xl font-semibold tracking-tight">History</h1>
          <p className="text-muted-foreground">
            Your past conversations, newest first. They stay in this browser.
          </p>
        </div>
        <History />
      </main>
    </div>
  );
}
