"use client";

import { LoaderCircle } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { useFormStatus } from "react-dom";

import { Button } from "@/components/ui/button";

// A form's button for a Server Action that takes a while (an investigation,
// reading a recording, a question). While its form is pending it is
// disabled and shows a spinner and `busy` ("Investigating…"), so a second
// click can't start a second run. It must sit inside the <form>:
// useFormStatus reads its parent.
//
// It submits the form, unless `type="button"`: the upload's button opens the
// file picker instead, and choosing a file submits.
export function PendingButton({
  label,
  busy,
  icon,
  type = "submit",
  ...props
}: Omit<ComponentProps<typeof Button>, "children" | "disabled"> & {
  label: string;
  busy: string;
  icon?: ReactNode;
}) {
  const { pending } = useFormStatus();
  return (
    <Button type={type} disabled={pending} aria-busy={pending} {...props}>
      {pending ? <LoaderCircle className="animate-spin" aria-hidden /> : icon}
      {pending ? busy : label}
    </Button>
  );
}
