import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { Suspense } from "react";

import { signOut } from "@/app/sign-in/actions";
import { Button } from "@/components/ui/button";
import { currentUser } from "@/lib/auth";
import { config } from "@/lib/config";

const NAV_LINK =
  "text-sm text-muted-foreground transition-colors hover:text-foreground";

const signInLink = (
  <Link href="/sign-in" className={NAV_LINK}>
    Sign in
  </Link>
);

// Who is signed in. It reads the session cookie, so it renders per request.
export async function Account() {
  const user = await currentUser().catch((error: unknown) => {
    unstable_rethrow(error); // Next.js's own signals while prerendering
    return null; // a header must not break the page, /health above all
  });
  if (!user) return signInLink;
  return (
    <form action={signOut} className="flex items-center gap-3">
      <span className="rounded-full bg-muted px-3 py-1 text-sm">
        {user.name} · {user.role}
      </span>
      <Button type="submit" variant="ghost" size="sm">
        Sign out
      </Button>
    </form>
  );
}

// The bar at the top of the pages: the product name, the chat, the voice
// line, dashboards,
// requests, policies, admin, and the visitor's settings (what WorkBot
// remembers). The admin's own settings are in the admin nav. A page that must
// be fully static (a policy) leaves out who is signed in: it reads a cookie.
export function SiteHeader({ account = true }: { account?: boolean }) {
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
          {account ? (
            <Suspense fallback={signInLink}>
              <Account />
            </Suspense>
          ) : (
            signInLink
          )}
        </nav>
      </div>
    </header>
  );
}
