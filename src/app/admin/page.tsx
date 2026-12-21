import type { Metadata } from "next";
import { Suspense } from "react";

import { listRequests } from "@/lib/requests";

import { Overview } from "./overview";

export const metadata: Metadata = {
  title: "Overview",
};

// The admin console's first page: how much work is in each status, and the
// latest requests.
export default function AdminOverviewPage() {
  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">Overview</h1>
        <p className="text-muted-foreground">
          How much work is waiting, and what was filed last.
        </p>
      </div>

      <Suspense fallback={<OverviewFallback />}>
        <OverviewData />
      </Suspense>
    </div>
  );
}

// listRequests awaits io(), so the counts render on each request.
async function OverviewData() {
  return <Overview requests={await listRequests()} />;
}

function OverviewFallback() {
  return (
    <div
      role="status"
      className="grid gap-4 sm:grid-cols-3"
      aria-label="Loading overview"
    >
      {/* A status region announces its content, not its label. */}
      <span className="sr-only">Loading overview</span>
      {[0, 1, 2].map((card) => (
        <div key={card} className="h-24 animate-pulse rounded-xl bg-muted" />
      ))}
    </div>
  );
}
