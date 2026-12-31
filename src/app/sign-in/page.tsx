import type { Metadata } from "next";
import { Suspense } from "react";

import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { safeNext } from "@/lib/auth";

import { signIn } from "./actions";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in with the key an admin gave you.",
};

// /sign-in?next=<path>: a key starts a session, then back to next. The form
// reads the query, so it renders per request inside Suspense.
export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-md flex-col gap-4 px-6 py-16">
        <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
        <p className="text-sm text-muted-foreground">
          Paste the key an admin gave you. It starts a session for 7 days.
        </p>
        <Suspense
          fallback={<div className="h-32 animate-pulse rounded-xl bg-muted" />}
        >
          <SignInForm searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

async function SignInForm({
  searchParams,
}: Pick<PageProps<"/sign-in">, "searchParams">) {
  const { next, error } = await searchParams;
  const to = safeNext(next);
  return (
    <form action={signIn} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={to} />
      <label className="flex flex-col gap-2 text-sm font-medium">
        Key
        <Input
          type="password"
          name="key"
          placeholder="wb_…"
          autoComplete="current-password"
          required
          className="font-mono"
        />
      </label>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          That key doesn&apos;t work.
        </p>
      )}
      <Button type="submit">Sign in</Button>
      {to !== "/" && (
        <p className="text-sm text-muted-foreground">
          You&apos;ll go back to <span className="font-mono">{to}</span>.
        </p>
      )}
    </form>
  );
}
