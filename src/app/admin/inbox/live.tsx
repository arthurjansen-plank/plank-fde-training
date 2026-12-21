"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";

import { PendingButton } from "@/components/pending-button";

// The inbox page's two client parts. The workflows change the rows after the
// page was sent, so both ask the server for the page again.

const EVERY_MS = 3000;
// When an event's outcome shows: a run takes a second or a few to act on it.
const AFTER_MS = [1000, 3000, 6000];

// Renders nothing; reads the page again every 3 seconds while its tab shows.
// The page includes it only while a document is being read.
export function AutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => {
      if (window.document.visibilityState === "visible") router.refresh();
    }, EVERY_MS);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}

// A button that sends one event, and shows why when it couldn't.
export function EventButton({
  action,
  label,
  busy,
  variant,
  "aria-label": ariaLabel,
}: {
  action: () => Promise<string | undefined>;
  "aria-label"?: string;
  label: string;
  busy: string;
  variant?: "default" | "outline";
}) {
  const router = useRouter();
  const [message, formAction] = useActionState(async () => {
    const message = await action();
    if (!message) {
      for (const ms of AFTER_MS) setTimeout(() => router.refresh(), ms);
    }
    return message;
  }, undefined);
  return (
    <form action={formAction} className="flex flex-col items-start gap-1">
      <PendingButton
        label={label}
        busy={busy}
        variant={variant}
        size="sm"
        aria-label={ariaLabel}
      />
      {message && (
        <p
          role="alert"
          className="max-w-48 text-xs whitespace-normal text-destructive"
        >
          {message}
        </p>
      )}
    </form>
  );
}
