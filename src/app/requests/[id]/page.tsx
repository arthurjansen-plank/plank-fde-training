import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { SiteHeader } from "@/components/site-header";
import { buttonVariants } from "@/components/ui/button";
import { track } from "@/lib/analytics";
import { listDocuments } from "@/lib/documents";
import { listRecordings } from "@/lib/recordings";
import { latestReport } from "@/lib/reports";
import { getRequest } from "@/lib/requests";

import { DocumentsSection } from "./documents-section";
import { RecordingsSection } from "./recordings-section";
import { RequestDetail } from "./request-detail";
import { ResearchSection } from "./research-section";
import { StatusButtons } from "./status-buttons";

export const metadata: Metadata = {
  title: "Request",
};

// The Investigate button's Server Action runs the research analyst, which
// may take up to its 300-second limit, and reading a recording takes about
// a minute; a page's maxDuration covers its Server Actions.
export const maxDuration = 300;

// The id is only known at request time, so the page reads it inside
// Suspense. An unknown id shows the 404 page. The shell has already been
// sent by then, so the status stays 200 and Next.js adds a noindex tag.
// Below the request, buttons move it to another status, a link opens the
// edit form, Documents the record of a document it was filed from (with
// the fields to check), the Research section shows the analyst's latest report, and
// Recordings the videos attached to the request, each read into a timeline.
export default function RequestPage({ params }: PageProps<"/requests/[id]">) {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-12">
        <Link
          href="/requests"
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          ← All requests
        </Link>

        <Suspense fallback={<RequestFallback />}>
          {params.then(({ id }) => (
            <RequestById id={id} />
          ))}
        </Suspense>
      </main>
    </div>
  );
}

async function RequestById({ id }: { id: string }) {
  const [request, report, recordings, documents] = await Promise.all([
    getRequest(id),
    latestReport(id),
    listRecordings(id),
    listDocuments(id),
  ]);
  if (!request) notFound();
  // A status change re-renders this page with refresh(), in the response to
  // its Server Action (a request with a Next-Action header). That render is
  // not a new visit, so it isn't counted as one.
  const answersAnAction = (await headers()).has("next-action");
  if (!answersAnAction) {
    await track("request_viewed", { requestId: request.id });
  }
  return (
    <div className="space-y-8">
      <RequestDetail request={request} />
      <DocumentsSection documents={documents} />
      <StatusButtons request={request} />
      <Link
        href={`/requests/${request.id}/edit`}
        className={buttonVariants({ variant: "outline" })}
      >
        Edit request
      </Link>
      <ResearchSection requestId={request.id} report={report} />
      <RecordingsSection requestId={request.id} recordings={recordings} />
    </div>
  );
}

function RequestFallback() {
  return (
    <div className="space-y-4" aria-label="Loading request">
      <div className="h-9 w-2/3 animate-pulse rounded-md bg-muted" />
      <div className="h-32 animate-pulse rounded-xl bg-muted" />
    </div>
  );
}
