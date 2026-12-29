// Generated from content/entities/location.json by npm run generate. Do not edit.
"use server";

import { redirect } from "next/navigation";

import { refuseAdmin } from "@/lib/admin";
import { createLocation, NewLocation } from "@/lib/entities/location";

// An empty field is left out, so its default applies.
function text(formData: FormData, key: string): string | undefined {
  const value = String(formData.get(key) ?? "").replaceAll("\r\n", "\n");
  return value.trim() === "" ? undefined : value;
}

function number(formData: FormData, key: string): number | undefined {
  const value = String(formData.get(key) ?? "").trim();
  return value === "" ? undefined : Number(value);
}

// A refusal comes back in the address as the name of what was wrong, never as
// text to show.
export async function addLocation(formData: FormData): Promise<void> {
  const refused = await refuseAdmin(String(formData.get("password") ?? ""));
  if (refused) redirect("/admin/locations?refused=password");

  const parsed = NewLocation.safeParse({
    name: text(formData, "name"),
    city: text(formData, "city"),
    kind: text(formData, "kind"),
    openedOn: text(formData, "openedOn"),
    docks: number(formData, "docks"),
  });
  if (!parsed.success) {
    redirect(
      `/admin/locations?refused=${String(parsed.error.issues[0].path[0])}`,
    );
  }
  await createLocation(parsed.data);
  redirect("/admin/locations");
}
