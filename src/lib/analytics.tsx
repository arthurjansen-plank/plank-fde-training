import { after, connection } from "next/server";
import { Suspense } from "react";

import { config } from "@/lib/config";
import type { Status, Team } from "@/lib/request-model";
import { visitorId } from "@/lib/visitor";

// Product analytics: the intake funnel, sent to PostHog.
//
//   request_form_viewed → request_submitted → request_viewed → request_status_changed
//
// Each event names the record it is about (requestId, team, status) and
// nothing a person typed: no titles, no details, no names. The type below is
// the list of events, so a new event or property has to be added here first.
// Without POSTHOG_KEY (tests, a fresh clone), nothing is sent.

export type AnalyticsEvents = {
  request_form_viewed: Record<string, never>;
  // channel: where it came from: the form, a message triaged by /api/intake,
  // a call on the voice line (/api/voice), or a document (/api/documents).
  request_submitted: {
    requestId: string;
    team: Team;
    channel: "form" | "api" | "voice" | "document";
  };
  request_viewed: { requestId: string };
  // from: the status before the change, so reopened requests can be counted.
  request_status_changed: { requestId: string; from: Status; status: Status };
  request_edited: { requestId: string; team: Team };
  // The research analyst filed a report on the request: what it cost, how
  // many findings, and how the run ended.
  request_investigated: {
    requestId: string;
    dollars: number;
    findings: number;
    outcome: "answered" | "steps" | "dollars" | "time";
  };
  // A recording was read into a timeline on the request: its length, and
  // how many frames the model described.
  recording_attached: {
    requestId: string;
    seconds: number;
    frames: number;
  };
};

export type AnalyticsEvent = keyof AnalyticsEvents;

const SEND_TIMEOUT_MS = 3000;

// Records one event. The visitor id is read now, while the request is still
// open; the post to PostHog runs inside after(), once the response is sent,
// so a slow or failing PostHog never slows down or breaks a page.
export async function track<E extends AnalyticsEvent>(
  event: E,
  properties: AnalyticsEvents[E],
): Promise<void> {
  const posthog = config.posthog;
  if (!posthog) return;

  const visitor = await visitorId();
  const timestamp = new Date().toISOString();

  after(async () => {
    try {
      await fetch(`${posthog.host}/i/v0/e/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
        body: JSON.stringify({
          api_key: posthog.key,
          event,
          // No cookie (a visit the proxy skipped): a one-off id, never a
          // shared "anonymous" that would merge strangers into one person.
          distinct_id: visitor ?? crypto.randomUUID(),
          timestamp,
          properties: {
            ...properties,
            // Anonymous events: PostHog keeps no person profile.
            $process_person_profile: false,
          },
        }),
      });
    } catch (error) {
      console.error(`Analytics: could not send ${event}:`, error);
    }
  });
}

type TrackProps<E extends AnalyticsEvent> = {
  event: E;
} & (AnalyticsEvents[E] extends Record<string, never>
  ? { properties?: AnalyticsEvents[E] }
  : { properties: AnalyticsEvents[E] });

// Records a page view when the page renders: <Track event="request_form_viewed" />.
// It reads the visitor cookie, so it waits inside its own Suspense boundary
// and the rest of the page can still be prerendered. Renders nothing.
export function Track<E extends AnalyticsEvent>(props: TrackProps<E>) {
  const { event, properties } = props as {
    event: E;
    properties?: AnalyticsEvents[E];
  };
  return (
    <Suspense fallback={null}>
      <TrackEvent event={event} properties={properties} />
    </Suspense>
  );
}

async function TrackEvent<E extends AnalyticsEvent>({
  event,
  properties,
}: {
  event: E;
  properties?: AnalyticsEvents[E];
}) {
  // Every visit counts, so never prerender this at build time.
  await connection();
  await track(event, (properties ?? {}) as AnalyticsEvents[E]);
  return null;
}
