import type { Metadata } from "next";

import { SiteHeader } from "@/components/site-header";
import { Track } from "@/lib/analytics";
import {
  PRIORITIES,
  PRIORITY_LABELS,
  TEAM_LABELS,
  TEAMS,
} from "@/lib/request-model";

import { RequestForm } from "./request-form";

export const metadata: Metadata = {
  title: "New request",
  description:
    "File a work request for the operations, finance or support team.",
};

// The schema's lists fill the selects. They are passed as props, so the
// client form doesn't import the server-side request store.
const teams = TEAMS.map((value) => ({ value, label: TEAM_LABELS[value] }));
const priorities = PRIORITIES.map((value) => ({
  value,
  label: PRIORITY_LABELS[value],
}));

export default function NewRequestPage() {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-6 py-12">
        <div className="space-y-1">
          <h1 className="text-3xl font-semibold tracking-tight">New request</h1>
          <p className="text-muted-foreground">
            Say what you need and which team should do it.
          </p>
        </div>

        <RequestForm teams={teams} priorities={priorities} />
        <Track event="request_form_viewed" />
      </main>
    </div>
  );
}
