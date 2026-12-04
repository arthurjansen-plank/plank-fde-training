import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { config } from "@/lib/config";

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b">
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between px-6">
          <Link href="/" className="text-lg font-semibold tracking-tight">
            {config.app.name}
          </Link>
          <nav>
            <Link
              href="/settings"
              className="text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              Settings
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center gap-8 px-6 py-24">
        <div className="max-w-2xl space-y-4">
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
            Workflows that run themselves.
          </h1>
          <p className="text-lg leading-8 text-muted-foreground">
            {config.app.name} is an enterprise workflow platform. It turns the
            work your team repeats every week, such as requests that need an
            approval, hand-offs between tools and reminders nobody sends, into
            workflows that run on their own, so people step in only where a
            decision is needed.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link href="/settings" className={buttonVariants({ size: "lg" })}>
            Open settings
          </Link>
          <a
            href="/api/health"
            className={buttonVariants({ variant: "outline", size: "lg" })}
          >
            Health check
          </a>
        </div>
      </main>
    </div>
  );
}
