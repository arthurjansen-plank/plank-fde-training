import Link from "next/link";

import { SiteHeader } from "@/components/site-header";

// What forbidden() renders: signed in, but the role is too low.
export default function Forbidden() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader account={false} />
      <main className="mx-auto flex w-full max-w-md flex-col gap-4 px-6 py-16">
        <h1 className="text-2xl font-semibold tracking-tight">
          You can&apos;t open this
        </h1>
        <p className="text-sm text-muted-foreground">
          Your role doesn&apos;t allow it. Ask an admin if you need it.
        </p>
        <Link href="/" className="text-sm underline underline-offset-4">
          Back to the home page
        </Link>
      </main>
    </div>
  );
}
