"use client";

import { Paperclip } from "lucide-react";
import { useActionState, useRef } from "react";

import { PendingButton } from "@/components/pending-button";

import type { AttachState } from "./actions";

// The Recordings section's upload. The button opens the file picker, and
// choosing a file submits the form at once, so attaching is one choice. The
// button stays disabled with "Reading the recording…" until the action ends:
// then refresh() shows the timeline, or the form shows why there is none.
export function RecordingUpload({
  action,
}: {
  action: (previous: AttachState, formData: FormData) => Promise<AttachState>;
}) {
  const [message, formAction] = useActionState(action, undefined);
  const form = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  return (
    <form
      ref={form}
      action={formAction}
      className="flex flex-col items-end gap-2"
    >
      <input
        ref={input}
        type="file"
        name="file"
        accept="video/*"
        hidden
        aria-label="Recording"
        onChange={(event) => {
          if (event.currentTarget.files?.length) form.current?.requestSubmit();
        }}
      />
      <PendingButton
        type="button"
        variant="outline"
        label="Attach a recording"
        busy="Reading the recording…"
        icon={<Paperclip aria-hidden />}
        onClick={() => input.current?.click()}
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
