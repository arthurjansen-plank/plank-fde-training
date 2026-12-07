import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { SiteHeader } from "@/components/site-header";
import { buttonVariants } from "@/components/ui/button";
import { listRequests } from "@/lib/requests";

import { RequestsTable } from "./requests-table";

export const metadata: Metadata = {
  title: "Requests",
  description: "Every work request filed for a team, newest first.",
};

export default function RequestsPage() {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-6 py-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-3xl font-semibold tracking-tight">Requests</h1>
            <p className="text-muted-foreground">
              Work filed for the operations, finance and support teams.
            </p>
          </div>
          <Link href="/requests/new" className={buttonVariants()}>
            New request
          </Link>
        </div>

        <Suspense fallback={<RequestsFallback />}>
          <Requests />
        </Suspense>
      </main>
    </div>
  );
}

// listRequests awaits io(), so this part renders on each request; while it
// waits, the fallback is what the prerendered shell shows.
async function Requests() {
  return <RequestsTable requests={await listRequests()} />;
}

function RequestsFallback() {
  return (
    <div className="space-y-2" aria-label="Loading requests">
      {[0, 1, 2].map((row) => (
        <div key={row} className="h-10 animate-pulse rounded-md bg-muted" />
      ))}
    </div>
  );
}
