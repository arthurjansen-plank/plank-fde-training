import type { Metadata } from "next";
import { Suspense } from "react";

import { FileUpload } from "@/components/file-upload";
import { ACCEPT } from "@/lib/documents";
import { isMoving, listInbox } from "@/lib/inbox";
import { listNotifications } from "@/lib/notify";
import { customer } from "@/lib/customer";

import { runReminders, uploadDocuments } from "./actions";
import { InboxTable } from "./inbox-table";
import { AutoRefresh, EventButton } from "./live";
import { Outbox } from "./outbox";

export const metadata: Metadata = {
  title: "Document inbox",
};

// The document inbox: upload a batch, follow each document through the
// approval workflow, answer the doubtful ones, and read what was sent.
export default function InboxPage() {
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-xl space-y-1">
          <h1 className="text-3xl font-semibold tracking-tight">
            Document inbox
          </h1>
          <p className="text-muted-foreground">
            Upload up to 10 PDFs or images (10 MB each, 50 MB together).{" "}
            {customer.assistant}
            files the ones it is sure of and waits for a reviewer on the rest.
          </p>
        </div>
        <FileUpload
          action={uploadDocuments}
          name="documents"
          accept={ACCEPT}
          multiple
          label="Upload documents"
          busy="Uploading…"
          inputLabel="Documents"
        />
      </div>

      <Suspense
        fallback={
          <div
            className="h-48 animate-pulse rounded-xl bg-muted"
            aria-label="Loading the inbox"
          />
        }
      >
        <InboxData />
      </Suspense>
    </div>
  );
}

// Both lists await io(), so they are read on each request.
async function InboxData() {
  const [items, messages] = await Promise.all([
    listInbox(),
    listNotifications(),
  ]);
  return (
    <>
      {items.some((item) => isMoving(item)) && <AutoRefresh />}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold tracking-tight">Documents</h2>
        <InboxTable items={items} />
      </section>
      <section className="space-y-3">
        <div className="flex items-start justify-between gap-4">
          <h2 className="text-lg font-semibold tracking-tight">Outbox</h2>
          <EventButton
            action={runReminders}
            label="Run the reminders now"
            busy="Starting…"
            variant="outline"
          />
        </div>
        <Outbox messages={messages} />
      </section>
    </>
  );
}
