"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { NewRequest } from "@/lib/request-model";
import { track } from "@/lib/analytics";
import { createRequest } from "@/lib/requests";

// The intake form's Server Action. It parses the form with the same schema
// as the API, then either returns the field errors or files the request.

const FIELDS = ["title", "details", "team", "priority"] as const;
type Field = (typeof FIELDS)[number];

export type FormState = {
  // One list of messages per field, from z.flattenError.
  errors?: Partial<Record<Field, string[]>>;
  // What was typed, so the form shows it again next to the errors.
  values?: Partial<Record<Field, string>>;
};

export async function fileRequest(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const values: Partial<Record<Field, string>> = {};
  for (const field of FIELDS) {
    const value = formData.get(field);
    if (typeof value === "string" && value !== "") values[field] = value;
  }

  const parsed = NewRequest.safeParse(values);
  if (!parsed.success) {
    return { errors: z.flattenError(parsed.error).fieldErrors, values };
  }

  const request = await createRequest(parsed.data);
  await track("request_submitted", {
    requestId: request.id,
    team: request.team,
    channel: "form",
  });
  // redirect throws, so nothing after it runs.
  redirect("/requests");
}
