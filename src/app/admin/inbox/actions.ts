"use server";

import path from "node:path";

import { refresh } from "next/cache";
import { z } from "zod";

import type { UploadState } from "@/components/file-upload";
import { inngest } from "@/inngest/client";
import {
  documentReceived,
  documentReviewed,
  remindersRequested,
} from "@/inngest/events";
import { fileSource } from "@/lib/documents";
import { discard, getItem, receive } from "@/lib/inbox";
import { rateLimiter } from "@/lib/rate-limit";
import { visitorId } from "@/lib/visitor";

// The inbox page's Server Actions. None does the work itself: each sends an
// event, and the durable workflows (src/inngest/) take it from there. Each
// returns nothing when it worked, or a message its button shows.
//
// The page has no login yet, like the rest of WorkBot, so an hour takes at
// most this many batches (each document is 2 model calls or more) and
// reminder runs, from everyone together (per server instance).
const MAX_FILES = 10;
const HOUR = 60 * 60 * 1000;
const batches = rateLimiter({ limit: 20, windowMs: HOUR });
const reminderRuns = rateLimiter({ limit: 10, windowMs: HOUR });

const ENGINE_DOWN = "The workflow engine didn't answer.";
const tryAgainIn = (seconds: number) =>
  `Try again in ${Math.ceil(seconds / 60)} min.`;

// Keeps each file under `documents` in the inbox and starts a run for each.
// All or nothing: one bad file refuses the batch, and when the events can't
// be sent the rows are deleted, so none waits for a run that never starts.
export async function uploadDocuments(
  _previous: UploadState,
  formData: FormData,
): Promise<UploadState> {
  const files = formData
    .getAll("documents")
    .filter((entry) => entry instanceof File);
  if (files.length === 0) return "Choose a PDF or an image.";
  if (files.length > MAX_FILES) {
    return `Upload at most ${MAX_FILES} documents at a time.`;
  }
  const batch: { name: string; data: Uint8Array }[] = [];
  for (const file of files) {
    const read = await fileSource(file);
    if ("error" in read) return `${file.name}: ${read.error}`;
    batch.push({
      name: path.basename(file.name).trim().slice(0, 200) || "document",
      data: read.source.data,
    });
  }
  const allowed = batches.hit("inbox");
  if (!allowed.ok) {
    return `Too many uploads for now. ${tryAgainIn(allowed.retryAfterSeconds)}`;
  }

  const uploader = (await visitorId()) ?? "anonymous";
  const ids: string[] = [];
  try {
    for (const file of batch) {
      ids.push((await receive({ ...file, uploader })).id);
    }
    await inngest.send(ids.map((id) => documentReceived.create({ id })));
  } catch (error) {
    console.error("Inbox: the upload failed:", error);
    await discard(ids);
    return `${ENGINE_DOWN} Nothing was uploaded; try again in a moment.`;
  }
  refresh();
  return undefined;
}

const Review = z.object({
  id: z.uuid(),
  decision: z.enum(["approve", "reject"]),
});

// A reviewer's answer: the run that waits on this document goes on. Both
// arguments are bound by the page but still come from the browser, so they
// are checked like any input.
export async function review(
  id: string,
  decision: "approve" | "reject",
): Promise<string | undefined> {
  const parsed = Review.safeParse({ id, decision });
  const item = parsed.success ? await getItem(parsed.data.id) : undefined;
  if (!parsed.success || item?.status !== "awaiting_review") {
    return "This document isn't waiting for a review.";
  }
  const answer = parsed.data;
  try {
    await inngest.send(
      documentReviewed.create(
        answer.decision === "approve"
          ? { id: answer.id, decision: "approve", corrected: {} }
          : { id: answer.id, decision: "reject" },
      ),
    );
  } catch (error) {
    console.error("Inbox: the review wasn't sent:", error);
    return `${ENGINE_DOWN} Try again in a moment.`;
  }
  return undefined;
}

// Runs the morning reminders now.
export async function runReminders(): Promise<string | undefined> {
  const allowed = reminderRuns.hit("inbox");
  if (!allowed.ok) {
    return `The reminders ran enough for now. ${tryAgainIn(allowed.retryAfterSeconds)}`;
  }
  try {
    await inngest.send(remindersRequested.create());
  } catch (error) {
    console.error("Inbox: the reminders weren't started:", error);
    return `${ENGINE_DOWN} Try again in a moment.`;
  }
  return undefined;
}
