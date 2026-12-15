"use client";

import { LoaderCircle, Search } from "lucide-react";
import { useFormStatus } from "react-dom";

import { Button } from "@/components/ui/button";

// The submit button of the Investigate form. A run takes up to 5 minutes, so
// while its form is pending the button is disabled and says so, with a
// spinner. It must sit inside the <form>: useFormStatus reads its parent.
export function InvestigateButton({
  label = "Investigate",
}: {
  label?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending} aria-busy={pending}>
      {pending ? (
        <LoaderCircle className="animate-spin" aria-hidden />
      ) : (
        <Search aria-hidden />
      )}
      {pending ? "Investigating…" : label}
    </Button>
  );
}
