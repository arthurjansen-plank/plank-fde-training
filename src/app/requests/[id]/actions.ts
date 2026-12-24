"use server";

import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { refresh } from "next/cache";
import { z } from "zod";

import { track } from "@/lib/analytics";
import { config } from "@/lib/config";
import { investigate } from "@/lib/investigate";
import { customerSections } from "@/lib/knowledge-tools";
import { rateLimiter } from "@/lib/rate-limit";
import { getRecording, saveRecording } from "@/lib/recordings";
import { saveReport } from "@/lib/reports";
import { STATUSES } from "@/lib/request-model";
import { getRequest, updateRequest } from "@/lib/requests";
import {
  askRecording,
  describeFrames,
  duration,
  extractFrames,
  summarize,
} from "@/lib/video";
import { modelFor } from "@/lib/routing";
import { withTrace } from "@/lib/tracing";
import type { UploadState } from "@/components/file-upload";

// The detail page's Server Action: moves a request to another status, then
// refresh() re-renders the page so it shows the new status without a reload.
// Each status button binds its own id and status, so the form sends no fields.

const StatusChange = z.object({
  id: z.uuid(),
  status: z.enum(STATUSES),
});

export async function changeStatus(id: string, status: string): Promise<void> {
  // Bound arguments still come from the client, so check them like any input.
  const parsed = StatusChange.safeParse({ id, status });
  if (!parsed.success) return;

  // The status before the change, for analytics. Moving a request to the
  // status it already has changes nothing, so it records nothing.
  const before = await getRequest(parsed.data.id);
  if (!before || before.status === parsed.data.status) return;

  const changed = await updateRequest(parsed.data.id, {
    status: parsed.data.status,
  });
  if (!changed) return;
  await track("request_status_changed", {
    requestId: changed.id,
    from: before.status,
    status: changed.status,
  });
  refresh();
}

// The page's other Server Action: the research analyst investigates the
// request (its title and details are the question) and files its report on
// it, then refresh() shows the report. It runs for minutes, so the page sets
// maxDuration = 300 to match the analyst's 300-second limit. The form calls
// it through useActionState: it returns nothing when the report is filed, or
// a message the form shows when no report was made.
//
// Each run costs real model calls, from a page with no login, so a request
// can be investigated at most 3 times an hour (per server instance).
const INVESTIGATIONS_PER_HOUR = 3;
const investigations = rateLimiter({
  limit: INVESTIGATIONS_PER_HOUR,
  windowMs: 60 * 60 * 1000,
});

export type InvestigateState = string | undefined;

// useActionState also passes the last state and the form data: neither is
// needed, since the id is bound and the form sends no fields.
export async function investigateRequest(
  id: string,
): Promise<InvestigateState> {
  const request = z.uuid().safeParse(id).success
    ? await getRequest(id)
    : undefined;
  if (!request) return "This request no longer exists.";
  const allowed = investigations.hit(request.id);
  if (!allowed.ok) {
    const minutes = Math.ceil(allowed.retryAfterSeconds / 60);
    return `A request can be investigated ${INVESTIGATIONS_PER_HOUR} times an hour. Try again in ${minutes} min.`;
  }

  const question = request.details
    ? `${request.title}\n\n${request.details}`
    : request.title;
  try {
    const result = await withTrace(
      { tenant: "admin", name: "investigate" },
      () =>
        investigate(question, modelFor("research"), {
          braveSearchKey: config.braveSearchKey,
          // The page has no sign-in: only what customers may read, so a
          // prompt injection has nothing internal to send out.
          sections: customerSections,
        }),
    );
    await saveReport(request.id, {
      report: result.report,
      findings: result.findings,
      dollars: result.usage.dollars,
    });
    await track("request_investigated", {
      requestId: request.id,
      dollars: result.usage.dollars,
      findings: result.findings.length,
      outcome: result.run.stopped,
    });
  } catch (error) {
    console.error("Investigate: the run failed:", error);
    return "The investigation failed, and no report was filed. Try again in a moment.";
  }
  refresh();
  return undefined;
}

// Recordings: a video attached to the request is read into frame notes and
// a timeline (src/lib/video.ts), saved on the request, and then answers
// questions from those notes. Both cost model calls from a page with no
// login, so each request has its own caps, per server instance like
// Investigate's: 3 recordings and 20 questions an hour.
const RECORDINGS_PER_HOUR = 3;
const QUESTIONS_PER_HOUR = 20;
// next.config.ts lets a Server Action's body (and the proxy) reach 50 MB.
const MAX_RECORDING_BYTES = 50 * 1024 * 1024;
const MAX_QUESTION_CHARS = 500;

const HOUR = 60 * 60 * 1000;
const uploads = rateLimiter({ limit: RECORDINGS_PER_HOUR, windowMs: HOUR });
const questions = rateLimiter({ limit: QUESTIONS_PER_HOUR, windowMs: HOUR });

const minutes = (seconds: number) => Math.ceil(seconds / 60);

export type AttachState = UploadState;

// The upload form's action, through useActionState: undefined when the
// recording was read and saved (refresh() shows its timeline), or a message
// the form shows. The video only lives in a temporary folder while ffmpeg
// reads it; the finally removes it, whatever happened.
export async function attachRecording(
  id: string,
  _previous: AttachState,
  formData: FormData,
): Promise<AttachState> {
  const request = z.uuid().safeParse(id).success
    ? await getRequest(id)
    : undefined;
  if (!request) return "This request no longer exists.";
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return "Choose a video file.";
  if (!file.type.startsWith("video/")) {
    return `${file.name} isn't a video. Attach an MP4, MOV or WebM file.`;
  }
  if (file.size > MAX_RECORDING_BYTES) {
    return "That video is over 50 MB. Attach a shorter one.";
  }
  const allowed = uploads.hit(request.id);
  if (!allowed.ok) {
    return `A request can take ${RECORDINGS_PER_HOUR} recordings an hour. Try again in ${minutes(allowed.retryAfterSeconds)} min.`;
  }

  // The name is shown on the page, never used as a path.
  const name = path.basename(file.name).slice(0, 200) || "recording";
  const dir = await mkdtemp(path.join(tmpdir(), "workbot-recording-"));
  try {
    const video = path.join(dir, "video");
    await writeFile(video, Buffer.from(await file.arrayBuffer()));
    const [frames, seconds] = await Promise.all([
      extractFrames(video),
      duration(video),
    ]);
    if (frames.length === 0) return "No frames could be read from that video.";
    const model = modelFor("read");
    const { scenes, summary } = await withTrace(
      { tenant: "admin", name: "recording" },
      async () => {
        const scenes = await describeFrames(frames, model);
        return { scenes, summary: await summarize(scenes, model, { seconds }) };
      },
    );
    await saveRecording(request.id, { name, seconds, scenes, summary });
    await track("recording_attached", {
      requestId: request.id,
      seconds,
      frames: frames.length,
    });
  } catch (error) {
    console.error("Recording: reading it failed:", error);
    return "The recording couldn't be read. Check it plays, then try again.";
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
  refresh();
  return undefined;
}

export type AskState =
  | { question: string; answer: string }
  | { question: string; error: string }
  | undefined;

// The question box under a timeline, through useActionState: the question
// and the answer (with its time), or the question and why there is none.
export async function askAboutRecording(
  recordingId: string,
  _previous: AskState,
  formData: FormData,
): Promise<AskState> {
  const question = String(formData.get("question") ?? "").trim();
  if (!question) return undefined;
  if (question.length > MAX_QUESTION_CHARS) {
    return {
      question: question.slice(0, 80) + "…",
      error: `Ask in at most ${MAX_QUESTION_CHARS} characters.`,
    };
  }
  const recording = await getRecording(recordingId);
  if (!recording)
    return { question, error: "This recording no longer exists." };
  const allowed = questions.hit(recording.requestId);
  if (!allowed.ok) {
    return {
      question,
      error: `A request can take ${QUESTIONS_PER_HOUR} questions an hour. Try again in ${minutes(allowed.retryAfterSeconds)} min.`,
    };
  }
  try {
    const answer = await withTrace(
      { tenant: "admin", name: "recording question" },
      () => askRecording(recording.scenes, question, modelFor("read")),
    );
    return { question, answer };
  } catch (error) {
    console.error("Recording: the question failed:", error);
    return { question, error: "No answer this time. Try again in a moment." };
  }
}
