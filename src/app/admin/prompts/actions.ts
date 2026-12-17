"use server";

import { refresh } from "next/cache";

import { refuseAdmin } from "@/lib/admin";
import {
  addVersion,
  NewVersion,
  setShares,
  SplitError,
  SYSTEM,
} from "@/lib/prompts";

// The prompts page's Server Actions. In production each asks for the admin
// password first: what they change reaches every visitor.

// What a form shows after a submit: a message when nothing was saved, and
// what the person typed, so they don't type it again. Never the password.
export type FormState = {
  error?: string;
  values?: Record<string, string>;
};

const FAILED = "It wasn't saved. Try again in a moment.";
const field = (formData: FormData, name: string) =>
  String(formData.get(name) ?? "");

// Adds a version of the system prompt, with no traffic yet.
export async function addPrompt(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = {
    text: field(formData, "text"),
    note: field(formData, "note"),
  };
  const refused = await refuseAdmin(field(formData, "password"));
  if (refused) return { error: refused, values };
  const parsed = NewVersion.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0].message, values };
  try {
    await addVersion(SYSTEM, parsed.data.text, parsed.data.note);
  } catch (error) {
    console.error("Prompts: the version wasn't added:", error);
    return { error: FAILED, values };
  }
  refresh();
  return {};
}

// Saves the split: one `share-<version>` field per version, in percent.
export async function saveSplit(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const values: Record<string, string> = {};
  const shares: Record<number, number> = {};
  for (const [key, value] of formData) {
    const version = /^share-(\d{1,9})$/.exec(key)?.[1];
    if (!version) continue;
    values[version] = String(value);
    // An empty field is NaN, not 0: setShares refuses it.
    shares[Number(version)] = String(value).trim() ? Number(value) : NaN;
  }
  const refused = await refuseAdmin(field(formData, "password"));
  if (refused) return { error: refused, values };
  try {
    await setShares(SYSTEM, shares);
  } catch (error) {
    if (error instanceof SplitError) return { error: error.message, values };
    console.error("Prompts: the split wasn't saved:", error);
    return { error: FAILED, values };
  }
  refresh();
  return {};
}
