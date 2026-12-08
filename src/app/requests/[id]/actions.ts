"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { STATUSES } from "@/lib/request-model";
import { track } from "@/lib/analytics";
import { getRequest, updateRequest } from "@/lib/requests";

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

  // The status before the change, for analytics. Moving a request to the
  // status it already has changes nothing, so it records nothing.
  const before = await getRequest(parsed.data.id);
  if (!before || before.status === parsed.data.status) return;

  const changed = await updateRequest(parsed.data.id, {
    status: parsed.data.status,
  });
  if (!changed) return;
  await track("request_status_changed", {
    requestId: changed.id,
    from: before.status,
    status: changed.status,
  });
  refresh();
}
