import type { Metadata } from "next";
import { Suspense } from "react";

import { traceSummary } from "@/lib/tracing";

import { Traces } from "./traces";

export const metadata: Metadata = {
  title: "Traces",
};

// Every model call of the last 24 hours: what it cost, how long it took and
// whom it served.
export default function TracesPage() {
  return (
    <div className="space-y-8">
      <div className="max-w-xl space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">Traces</h1>
        <p className="text-muted-foreground">
          Every model call of the last 24 hours: what it cost, how long it took
          and whom it served. Never what was said.
        </p>
      </div>
      <Suspense
        fallback={
          <div
            className="h-48 animate-pulse rounded-xl bg-muted"
            aria-label="Loading the traces"
          />
        }
      >
        <TracesData />
      </Suspense>
    </div>
  );
}

// traceSummary awaits io(), so the numbers are read on each request.
async function TracesData() {
  return <Traces summary={await traceSummary(24)} />;
}
