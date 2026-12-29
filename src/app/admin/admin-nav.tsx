"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";

import { PAGES } from "@/lib/entities/pages";

// The admin console's side navigation. A client component only because it
// reads the current path, to mark the page you are on.

export const ADMIN_LINKS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/inbox", label: "Inbox" },
  { href: "/admin/traces", label: "Traces" },
  { href: "/admin/evals", label: "Evals" },
  { href: "/admin/prompts", label: "Prompts" },
  { href: "/admin/tickets", label: "Tickets" },
  // One page per generated entity (content/entities/, npm run generate).
  ...PAGES,
  { href: "/admin/settings", label: "Settings" },
] as const;

// /admin is active only on itself; other links also match their sub-pages.
export function isActive(href: string, pathname: string): boolean {
  if (href === "/admin") return pathname === "/admin";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AdminNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Admin" className="flex gap-1 md:flex-col">
      {ADMIN_LINKS.map(({ href, label }) => {
        const active = isActive(href, pathname);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-md px-3 py-2 text-sm transition-colors",
              active
                ? "bg-muted font-medium text-foreground"
                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
