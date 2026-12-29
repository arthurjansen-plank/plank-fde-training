import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { RequestForm } from "@/app/requests/new/request-form";
import { SiteHeader } from "@/components/site-header";
import { PRIORITIES, PRIORITY_LABELS } from "@/lib/request-model";
import { TEAM_LABELS, TEAMS } from "@/lib/customer";
import { getRequest } from "@/lib/requests";

import { editRequest } from "./actions";

export const metadata: Metadata = {
  title: "Edit request",
};

const teams = TEAMS.map((value) => ({ value, label: TEAM_LABELS[value] }));
const priorities = PRIORITIES.map((value) => ({
  value,
  label: PRIORITY_LABELS[value],
}));

// /requests/<id>/edit: the request form, filled in with the request's values.
// The id is only known at request time, so the form loads inside Suspense;
// an unknown id shows the 404 page. The status is changed on the request's
// own page, with its buttons.
export default function EditRequestPage({
  params,
}: PageProps<"/requests/[id]/edit">) {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-6 py-12">
        <div className="space-y-1">
          <h1 className="text-3xl font-semibold tracking-tight">
            Edit request
          </h1>
          <p className="text-muted-foreground">
            Change what is needed, the team or the priority.
          </p>
        </div>

        <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
          {params.then(({ id }) => (
            <EditForm id={id} />
          ))}
        </Suspense>
      </main>
    </div>
  );
}

async function EditForm({ id }: { id: string }) {
  const request = await getRequest(id);
  if (!request) notFound();

  return (
    <div className="grid gap-4">
      <RequestForm
        teams={teams}
        priorities={priorities}
        action={editRequest.bind(null, request.id)}
        initialValues={{
          title: request.title,
          details: request.details,
          team: request.team,
          priority: request.priority,
        }}
        submitLabel="Save changes"
        pendingLabel="Saving…"
      />
      <Link
        href={`/requests/${request.id}`}
        className="text-sm text-muted-foreground hover:text-foreground"
      >
        Cancel
      </Link>
    </div>
  );
}
