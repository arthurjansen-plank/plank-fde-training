import type { Metadata } from "next";

import { FileText } from "lucide-react";

import { FileUpload } from "@/components/file-upload";
import { SiteHeader } from "@/components/site-header";
import { Track } from "@/lib/analytics";
import { ACCEPT } from "@/lib/documents";
import {
  PRIORITIES,
  PRIORITY_LABELS,
  TEAM_LABELS,
  TEAMS,
} from "@/lib/request-model";

import { submitDocument } from "./actions";
import { RequestForm } from "./request-form";
import { teamList } from "@/lib/customer";

export const metadata: Metadata = {
  title: "New request",
  description: `File a work request for the ${teamList()} team.`,
};

// The schema's lists fill the selects. They are passed as props, so the
// client form doesn't import the server-side request store.
// Filing from a document is 2 model calls or more, with retries; a page's
// maxDuration covers its Server Actions.
export const maxDuration = 120;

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
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-3xl font-semibold tracking-tight">
              New request
            </h1>
            <p className="text-muted-foreground">
              Say what you need and which team should do it, or file it from an
              invoice, an email, a letter or a job posting (PDF or image).
            </p>
          </div>
          <FileUpload
            action={submitDocument}
            name="document"
            accept={ACCEPT}
            label="File it from a document"
            busy="Reading the document…"
            inputLabel="Document"
            icon={<FileText aria-hidden />}
          />
        </div>

        <RequestForm teams={teams} priorities={priorities} />
        <Track event="request_form_viewed" />
      </main>
    </div>
  );
}
