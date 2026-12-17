"use client";

import { Paperclip } from "lucide-react";
import { type ReactNode, useActionState, useRef } from "react";

import { PendingButton } from "@/components/pending-button";

// A one-choice upload: the button opens the file picker, and choosing a file
// submits the form at once. The button stays disabled with its busy label
// until the Server Action ends; the action then refreshes or redirects, or
// returns a message, which shows under the button. With `multiple`, one
// choice can be several files. Recordings on the request page, "File it from
// a document" on /requests/new and the document inbox use it.

// undefined when the file was taken, or why it wasn't.
export type UploadState = string | undefined;

export function FileUpload({
  action,
  name = "file",
  accept,
  multiple = false,
  label,
  busy,
  inputLabel,
  icon = <Paperclip aria-hidden />,
  align = "end",
}: {
  action: (previous: UploadState, formData: FormData) => Promise<UploadState>;
  // The form field the file goes under.
  name?: string;
  accept: string;
  multiple?: boolean;
  label: string;
  busy: string;
  // The hidden input's accessible name.
  inputLabel: string;
  icon?: ReactNode;
  align?: "start" | "end";
}) {
  const [message, formAction] = useActionState(action, undefined);
  const form = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  return (
    <form
      ref={form}
      action={formAction}
      className={`flex flex-col gap-2 ${align === "end" ? "items-end" : "items-start"}`}
    >
      <input
        ref={input}
        type="file"
        name={name}
        accept={accept}
        multiple={multiple}
        hidden
        aria-label={inputLabel}
        onChange={(event) => {
          if (event.currentTarget.files?.length) form.current?.requestSubmit();
        }}
      />
      <PendingButton
        type="button"
        variant="outline"
        label={label}
        busy={busy}
        icon={icon}
        onClick={() => input.current?.click()}
      />
      {message && (
        <p
          role="alert"
          className={`max-w-xs text-sm text-destructive ${align === "end" ? "text-right" : ""}`}
        >
          {message}
        </p>
      )}
    </form>
  );
}
