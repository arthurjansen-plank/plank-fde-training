"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import type { FormState } from "@/app/requests/new/actions";
import { track } from "@/lib/analytics";
import { NewRequest } from "@/lib/request-model";
import { updateRequest } from "@/lib/requests";

// The edit form's Server Action. The page binds the request's id, so the form
// sends only the fields. They are checked with the same rules as filing; then
// the request is updated and the browser goes back to its page.

const FIELDS = ["title", "details", "team", "priority"] as const;

export async function editRequest(
  id: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  // The bound id still comes from the client, so check it like any input.
  if (!z.uuid().safeParse(id).success) redirect("/requests");

  const values: NonNullable<FormState["values"]> = {};
  for (const field of FIELDS) {
    const value = formData.get(field);
    if (typeof value === "string" && value !== "") values[field] = value;
  }

  const parsed = NewRequest.safeParse(values);
  if (!parsed.success) {
    return { errors: z.flattenError(parsed.error).fieldErrors, values };
  }

  const updated = await updateRequest(id, parsed.data);
  // The request was deleted meanwhile, or never existed.
  if (!updated) redirect("/requests");

  await track("request_edited", {
    requestId: updated.id,
    team: updated.team,
  });
  // redirect throws, so nothing after it runs.
  redirect(`/requests/${updated.id}`);
}
