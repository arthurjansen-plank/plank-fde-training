import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { SiteHeader } from "@/components/site-header";
import { customer } from "@/lib/customer";
import { listMemories } from "@/lib/memory";
import { visitorId } from "@/lib/visitor";

import { MemoryList } from "./memory-list";

export const metadata: Metadata = {
  title: "Settings",
  description: `What ${customer.assistant} remembers about you from your chats, and a way to forget it.`,
};

// /settings: the visitor's memories (src/lib/memory.ts), grouped by kind.
// The list reads the visitor cookie, so it renders per request inside
// Suspense; the heading is prerendered.
export default function SettingsPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-6 py-12">
        <header className="flex flex-col gap-1">
          <p className="text-sm font-medium text-muted-foreground">Settings</p>
          <h1 className="text-3xl font-semibold tracking-tight">
            What {customer.assistant} remembers
          </h1>
          <p className="text-muted-foreground">
            Facts taken from your chats and added to new conversations. Forget
            any of them at any time.
          </p>
        </header>
        <Suspense fallback={<MemoriesFallback />}>
          <Memories />
        </Suspense>
      </main>
    </div>
  );
}

async function Memories() {
  await connection();
  const visitor = await visitorId();
  return <MemoryList memories={visitor ? await listMemories(visitor) : []} />;
}

function MemoriesFallback() {
  return (
    <div className="space-y-4" aria-label="Loading memories">
      <div className="h-40 animate-pulse rounded-xl bg-muted" />
      <div className="h-24 animate-pulse rounded-xl bg-muted" />
    </div>
  );
}
