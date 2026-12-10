"use server";

import { refresh } from "next/cache";

import { forget, forgetAll } from "@/lib/memory";
import { visitorId } from "@/lib/visitor";

// The /settings page's Server Functions. Each one runs on the server and
// acts only on the caller's own memories: the visitor comes from their
// cookie, never from the form, so nobody can forget someone else's facts.
// refresh() re-renders the page so the list shows the change.

export async function forgetMemory(id: string): Promise<void> {
  const visitor = await visitorId();
  if (!visitor) return;
  // A bound id still comes from the client: forget() checks it is a UUID
  // and that it belongs to this visitor.
  if (await forget(visitor, String(id))) refresh();
}

export async function forgetAllMemories(): Promise<void> {
  const visitor = await visitorId();
  if (!visitor) return;
  if ((await forgetAll(visitor)) > 0) refresh();
}
