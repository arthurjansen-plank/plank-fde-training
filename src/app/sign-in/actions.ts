"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { endSession, safeNext, startSession } from "@/lib/auth";

const COOKIE = "workbot_session";

// The key is a secret: it is never sent back to the page or put in a URL.
export async function signIn(formData: FormData): Promise<void> {
  const next = safeNext(formData.get("next"));
  const key = String(formData.get("key") ?? "").trim();
  const session = key ? await startSession(key) : null;
  if (!session) {
    redirect(`/sign-in?${new URLSearchParams({ error: "key", next })}`);
  }

  // Next.js sets x-forwarded-proto itself when no proxy in front of it did.
  const proto = (await headers()).get("x-forwarded-proto");
  (await cookies()).set(COOKIE, session.token, {
    httpOnly: true,
    sameSite: "lax",
    secure: proto?.split(",")[0] === "https",
    path: "/",
    maxAge: 7 * 24 * 60 * 60,
  });
  redirect(next);
}

export async function signOut(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await endSession(token);
  jar.delete(COOKIE);
  redirect("/");
}
