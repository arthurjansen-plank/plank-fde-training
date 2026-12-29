import { FileUpload } from "@/components/file-upload";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatFiledAt } from "@/lib/format";
import type { Recording } from "@/lib/recordings";
import { customer } from "@/lib/customer";

import { askAboutRecording, attachRecording } from "./actions";
import { RecordingQuestion } from "./recording-question";

// On /requests/<id>, below the research: the recordings attached to the
// request, newest first. Each shows its name, its length, when it was read
// and how many frames, the timeline, and a box for questions about it. The
// upload and the questions are Server Actions bound to their ids.

// Seconds as m:ss. (src/lib/video.ts has the same clock, but it spawns
// ffmpeg, so this page keeps its own.)
function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function RecordingsSection({
  requestId,
  recordings,
}: {
  requestId: string;
  recordings: Recording[];
}) {
  return (
    <Card aria-label="Recordings">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <CardTitle>Recordings</CardTitle>
          <p className="text-sm text-muted-foreground">
            {recordings.length > 0 ? (
              <>
                <b className="text-foreground">{recordings.length}</b>{" "}
                {recordings.length === 1 ? "recording" : "recordings"}
              </>
            ) : (
              "No recordings yet"
            )}
          </p>
        </div>
        <FileUpload
          action={attachRecording.bind(null, requestId)}
          accept="video/*"
          label="Attach a recording"
          busy="Reading the recording…"
          inputLabel="Recording"
        />
      </CardHeader>
      <CardContent className="space-y-6">
        {recordings.length === 0 ? (
          <p className="text-muted-foreground">
            Attach a short video (up to 50 MB). {customer.assistant} takes a
            frame every 2 seconds, describes each one and writes a timeline you
            can ask about.
          </p>
        ) : (
          recordings.map((recording) => (
            <section
              key={recording.id}
              aria-label={recording.name}
              className="space-y-4 rounded-lg border p-4"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-semibold break-all">{recording.name}</h3>
                <p className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
                  <b className="text-foreground" data-recording="length">
                    {clock(recording.seconds)}
                  </b>
                  <span>
                    Read {formatFiledAt(recording.createdAt.toISOString())} UTC
                  </span>
                  <span>
                    <b className="text-foreground">{recording.scenes.length}</b>{" "}
                    {recording.scenes.length === 1 ? "frame" : "frames"}
                  </span>
                </p>
              </div>
              {recording.summary.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No timeline: nothing was described.
                </p>
              ) : (
                <ol
                  className="space-y-2 text-sm leading-6"
                  aria-label="Timeline"
                >
                  {recording.summary.map((span, i) => (
                    <li key={i} className="grid grid-cols-[6.5rem_1fr] gap-3">
                      <span className="font-mono text-muted-foreground">
                        {clock(span.from)}–{clock(span.to)}
                      </span>
                      <span>{span.text}</span>
                    </li>
                  ))}
                </ol>
              )}
              <RecordingQuestion
                action={askAboutRecording.bind(null, recording.id)}
              />
            </section>
          ))
        )}
      </CardContent>
    </Card>
  );
}
