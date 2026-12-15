"use client";

import { useActionState } from "react";

import { PendingButton } from "@/components/pending-button";
import { Input } from "@/components/ui/input";

import type { AskState } from "./actions";

// The question box under a recording's timeline. The answer comes from the
// frame notes saved with the recording, with the time it refers to; it
// shows under the box with the question it answers, until the next one.
export function RecordingQuestion({
  action,
}: {
  action: (previous: AskState, formData: FormData) => Promise<AskState>;
}) {
  const [last, formAction] = useActionState(action, undefined);
  return (
    <div className="space-y-3">
      <form action={formAction} className="flex gap-2">
        <Input
          name="question"
          required
          maxLength={500}
          aria-label="Ask about the recording"
          placeholder="Ask about the recording, e.g. What did the error say?"
        />
        <PendingButton variant="outline" label="Ask" busy="Asking…" />
      </form>
      {last && (
        <div className="space-y-1 rounded-lg bg-muted px-4 py-3 text-sm leading-6">
          <p className="text-muted-foreground">{last.question}</p>
          {"answer" in last ? (
            <p data-answer>{last.answer}</p>
          ) : (
            <p role="alert" className="text-destructive">
              {last.error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
