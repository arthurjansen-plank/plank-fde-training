"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { setRequestStatus, STATUSES } from "@/lib/requests";

// The detail page's Server Action: moves a request to another status, then
// refresh() re-renders the page so it shows the new status without a reload.
// Each status button binds its own id and status, so the form sends no fields.

const StatusChange = z.object({
  id: z.uuid(),
  status: z.enum(STATUSES),
});

export async function changeStatus(id: string, status: string): Promise<void> {
  // Bound arguments still come from the client, so check them like any input.
  const parsed = StatusChange.safeParse({ id, status });
  if (!parsed.success) return;

  if (setRequestStatus(parsed.data.id, parsed.data.status)) refresh();
}
