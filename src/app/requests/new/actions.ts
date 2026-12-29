"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import type { UploadState } from "@/components/file-upload";
import { track } from "@/lib/analytics";
import { fileSource, ingest, INGEST_SECONDS, isTimeout } from "@/lib/documents";
import { ExtractionError } from "@/lib/extract";
import { createRequest, NewRequest } from "@/lib/requests";
import { withTrace } from "@/lib/tracing";
import { visitorId } from "@/lib/visitor";
import { modelFor } from "@/lib/routing";
import { chatRetryAfter } from "@/lib/web-chat";
import { customer } from "@/lib/customer";

// The intake form's Server Action. It parses the form with the same schema
// as the API, then either returns the field errors or files the request.

const FIELDS = ["title", "details", "team", "priority"] as const;
type Field = (typeof FIELDS)[number];

export type FormState = {
  // One list of messages per field, from z.flattenError.
  errors?: Partial<Record<Field, string[]>>;
  // What was typed, so the form shows it again next to the errors.
  values?: Partial<Record<Field, string>>;
};

export async function fileRequest(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const values: Partial<Record<Field, string>> = {};
  for (const field of FIELDS) {
    const value = formData.get(field);
    if (typeof value === "string" && value !== "") values[field] = value;
  }

  const parsed = NewRequest.safeParse(values);
  if (!parsed.success) {
    return { errors: z.flattenError(parsed.error).fieldErrors, values };
  }

  const request = await createRequest(parsed.data);
  await track("request_submitted", {
    requestId: request.id,
    team: request.team,
    channel: "form",
  });
  // redirect throws, so nothing after it runs.
  redirect("/requests");
}

// "File it from a document": the file under `document` is classified,
// extracted and filed (ingest), and the browser goes to the new request.
// Returns why when nothing was filed; it never throws for a bad file or a
// record that never fit. Limited like the web chat: each document is 2
// model calls or more.
export async function submitDocument(
  _previous: UploadState,
  formData: FormData,
): Promise<UploadState> {
  const retryAfter = chatRetryAfter({ visitor: await visitorId() });
  if (retryAfter !== undefined) {
    return `Too many documents for now. Try again in ${retryAfter} seconds.`;
  }
  const file = formData.get("document");
  if (!(file instanceof File)) return "Choose a PDF or an image.";
  const read = await fileSource(file);
  if ("error" in read) return read.error;

  let id: string;
  try {
    const { request } = await withTrace(
      { tenant: "api", name: "document" },
      () =>
        ingest(read.source, file.name, modelFor("extract"), {
          signal: AbortSignal.timeout(INGEST_SECONDS * 1000),
        }),
    );
    id = request.id;
    await track("request_submitted", {
      requestId: request.id,
      team: request.team,
      channel: "document",
    });
  } catch (error) {
    console.error("Filing a document failed:", error);
    if (error instanceof ExtractionError) {
      return `${customer.assistant} couldn't read that document. Try a clearer copy.`;
    }
    return isTimeout(error)
      ? "Reading that document took too long. Try a smaller file."
      : `${customer.assistant} couldn't file that document. Try again.`;
  }
  redirect(`/requests/${id}`);
}
