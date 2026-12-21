import Link from "next/link";

import { config } from "@/lib/config";

const NAV_LINK =
  "text-sm text-muted-foreground transition-colors hover:text-foreground";

// The bar at the top of the pages: the product name, the chat, the voice
// line, dashboards,
// requests, policies, admin, and the visitor's settings (what WorkBot
// remembers). The admin's own settings are in the admin nav.
export function SiteHeader() {
  return (
    <header className="border-b">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between px-6">
        <Link href="/" className="text-lg font-semibold tracking-tight">
          {config.app.name}
        </Link>
        <nav aria-label="Main" className="flex items-center gap-6">
          <Link href="/chat" className={NAV_LINK}>
            Chat
          </Link>
          <Link href="/voice" className={NAV_LINK}>
            Voice
          </Link>
          <Link href="/dashboards" className={NAV_LINK}>
            Dashboards
          </Link>
          <Link href="/requests" className={NAV_LINK}>
            Requests
          </Link>
          <Link href="/policies" className={NAV_LINK}>
            Policies
          </Link>
          <Link href="/admin" className={NAV_LINK}>
            Admin
          </Link>
          <Link href="/settings" className={NAV_LINK}>
            Settings
          </Link>
        </nav>
      </div>
    </header>
  );
}
