import Link from "next/link";

import { config } from "@/lib/config";

const LINK_CLASS = "transition-colors hover:text-foreground";

// Shown at the bottom of every page, from the root layout.
export function SiteFooter() {
  return (
    <footer className="border-t">
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-4 px-6 py-6 text-sm text-muted-foreground">
        <p>{config.app.name}, built in Plank&apos;s AI FDE Course.</p>
        <nav aria-label="Footer" className="flex gap-6">
          <Link href="/admin/settings" className={LINK_CLASS}>
            Admin settings
          </Link>
          <Link href="/health" className={LINK_CLASS}>
            Health
          </Link>
          <a
            href="https://github.com/arthurjansen-plank/plank-fde-training"
            className={LINK_CLASS}
          >
            GitHub
          </a>
        </nav>
      </div>
    </footer>
  );
}
