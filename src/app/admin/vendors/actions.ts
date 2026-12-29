// Generated from content/entities/vendor.json by npm run generate. Do not edit.
"use server";

import { redirect } from "next/navigation";

import { refuseAdmin } from "@/lib/admin";
import { createVendor, NewVendor } from "@/lib/entities/vendor";

// An empty field is left out, so its default applies.
function text(formData: FormData, key: string): string | undefined {
  const value = String(formData.get(key) ?? "").replaceAll("\r\n", "\n");
  return value.trim() === "" ? undefined : value;
}

// A refusal comes back in the address as the name of what was wrong, never as
// text to show.
export async function addVendor(formData: FormData): Promise<void> {
  const refused = await refuseAdmin(String(formData.get("password") ?? ""));
  if (refused) redirect("/admin/vendors?refused=password");

  const parsed = NewVendor.safeParse({
    name: text(formData, "name"),
    email: text(formData, "email"),
    phone: text(formData, "phone"),
    category: text(formData, "category"),
    active: formData.get("active") === "on",
    notes: text(formData, "notes"),
  });
  if (!parsed.success) {
    redirect(
      `/admin/vendors?refused=${String(parsed.error.issues[0].path[0])}`,
    );
  }
  await createVendor(parsed.data);
  redirect("/admin/vendors");
}
