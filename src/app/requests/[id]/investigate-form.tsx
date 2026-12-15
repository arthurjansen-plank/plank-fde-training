"use client";

import { Search } from "lucide-react";
import { useActionState } from "react";

import { PendingButton } from "@/components/pending-button";

import type { InvestigateState } from "./actions";

// The Research section's form. useActionState keeps what the last run said:
// nothing when the report was filed (the page refreshes to show it), or a
// message when none was made (the hourly limit, a failed run), shown under
// the button so a refused click never looks like a success.
export function InvestigateForm({
  action,
  label,
}: {
  action: (
    previous: InvestigateState,
    formData: FormData,
  ) => Promise<InvestigateState>;
  label: string;
}) {
  const [message, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} className="flex flex-col items-end gap-2">
      <PendingButton
        label={label}
        busy="Investigating…"
        icon={<Search aria-hidden />}
      />
      {message && (
        <p
          role="alert"
          className="max-w-xs text-right text-sm text-destructive"
        >
          {message}
        </p>
      )}
    </form>
  );
}
