"use client";

import { RefreshCw } from "lucide-react";
import { useActionState } from "react";

import { PendingButton } from "@/components/pending-button";

import { syncNow } from "./actions";

// The "Sync now" button and the message the pull answers with.
export function SyncForm() {
  const [message, action] = useActionState(syncNow, undefined);
  return (
    <form action={action} className="flex flex-col items-end gap-1">
      <PendingButton
        label="Sync now"
        busy="Pulling…"
        icon={<RefreshCw aria-hidden />}
      />
      {message ? (
        <p role="status" className="text-sm text-muted-foreground">
          {message}
        </p>
      ) : null}
    </form>
  );
}
