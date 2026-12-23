import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { SiteHeader } from "@/components/site-header";
import { buttonVariants } from "@/components/ui/button";
import { parseRequestFilters } from "@/lib/request-model";
import { listRequests } from "@/lib/requests";

import { RequestFilters } from "./request-filters";
import { RequestsTable } from "./requests-table";
import { teamList } from "@/lib/customer";

export const metadata: Metadata = {
  title: "Requests",
  description: "Every work request filed for a team, newest first.",
};

export default function RequestsPage({ searchParams }: PageProps<"/requests">) {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-6 py-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-3xl font-semibold tracking-tight">Requests</h1>
            <p className="text-muted-foreground">
              Work filed for a team: {teamList()}.
            </p>
          </div>
          <Link href="/requests/new" className={buttonVariants()}>
            New request
          </Link>
        </div>

        <Suspense fallback={<RequestsFallback />}>
          <Requests searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

// The filters come from the address and listRequests awaits io(), so this
// part renders on each request; while it waits, the fallback is what the
// prerendered shell shows.
async function Requests({
  searchParams,
}: {
  searchParams: PageProps<"/requests">["searchParams"];
}) {
  const filters = parseRequestFilters(await searchParams);
  const requests = await listRequests(filters);
  return (
    <div className="space-y-6">
      <RequestFilters filters={filters} />
      <RequestsTable
        requests={requests}
        filtered={Boolean(filters.team || filters.status)}
      />
    </div>
  );
}

function RequestsFallback() {
  return (
    <div className="space-y-2" role="status" aria-label="Loading requests">
      <span className="sr-only">Loading requests</span>
      {[0, 1, 2, 3, 4].map((row) => (
        <div key={row} className="h-10 animate-pulse rounded-md bg-muted" />
      ))}
    </div>
  );
}
