import type { Metadata } from "next";
import { headers } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";

import { SiteHeader } from "@/components/site-header";
import { buttonVariants } from "@/components/ui/button";
import { getHealth } from "@/lib/health";

import { HealthStatus } from "./health-status";

export const metadata: Metadata = {
  title: "System health",
  description:
    "Whether WorkBot and its database are up, and how to check from a terminal.",
};

// /health: the health check as a page. It runs the same check as
// /api/health (src/lib/health.ts) on every visit, inside Suspense, since the
// answer changes between requests. "Check again" reloads the page, so it
// works without JavaScript.
export default function HealthPage() {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-6 py-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-medium text-muted-foreground">
              /health · the same check as /api/health
            </p>
            <h1 className="text-3xl font-semibold tracking-tight">
              System health
            </h1>
          </div>
          <a href="/health" className={buttonVariants({ variant: "outline" })}>
            ↻ Check again
          </a>
        </div>

        <Suspense fallback={<p className="text-muted-foreground">Checking…</p>}>
          <CurrentHealth />
        </Suspense>
      </main>
    </div>
  );
}

async function CurrentHealth() {
  await connection();
  const [health, requestHeaders] = await Promise.all([getHealth(), headers()]);
  const host = requestHeaders.get("host") ?? "localhost:3000";
  const protocol =
    requestHeaders.get("x-forwarded-proto") ??
    (host.startsWith("localhost") ? "http" : "https");

  return (
    <HealthStatus
      health={health}
      baseUrl={`${protocol}://${host}`}
      checkedAt={new Date().toISOString()}
    />
  );
}
