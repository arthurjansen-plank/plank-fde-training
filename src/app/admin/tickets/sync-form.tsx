"use client";

import { RefreshCw, Scale } from "lucide-react";
import { type ReactNode, useActionState } from "react";

import { PendingButton } from "@/components/pending-button";

import { reconcileNow, syncNow } from "./actions";

// One button that runs a Server Action, and the message it answers with.
function ActionForm({
  run,
  label,
  busy,
  icon,
  variant,
}: {
  run: (previous: string | undefined) => Promise<string>;
  label: string;
  busy: string;
  icon: ReactNode;
  variant?: "outline";
}) {
  const [message, action] = useActionState(run, undefined);
  return (
    <form action={action} className="flex flex-col items-end gap-1">
      <PendingButton label={label} busy={busy} icon={icon} variant={variant} />
      {message ? (
        <p role="status" className="text-sm text-muted-foreground">
          {message}
        </p>
      ) : null}
    </form>
  );
}

// The "Reconcile now" and "Sync now" buttons.
export function SyncForm() {
  return (
    <div className="flex items-start gap-2">
      <ActionForm
        run={reconcileNow}
        label="Reconcile now"
        busy="Reconciling…"
        icon={<Scale aria-hidden />}
        variant="outline"
      />
      <ActionForm
        run={syncNow}
        label="Sync now"
        busy="Pulling…"
        icon={<RefreshCw aria-hidden />}
      />
    </div>
  );
}
