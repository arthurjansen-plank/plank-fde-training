import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import { POSTHOG_API_HOST } from "@/lib/config";

// An MCP server over PostHog's API, so Claude Code can check which analytics
// events fired, with which properties, and spot the ones that are missing.
// It only reads. It takes the function that calls the API, so tests pass a
// fake one and mcp/posthog.ts passes posthogApi() with the real settings.
//
// PostHog adds its own properties to every event ($lib, $ip, $geoip_...,
// $process_person_profile); the tools strip every property that starts with
// $, so answers show only what WorkBot sent.

// Calls GET <host>/api/projects/<id><path>?<query> and returns the JSON.
export type PosthogApi = (
  path: string,
  query?: Record<string, string | undefined>,
) => Promise<unknown>;

// The host is always PostHog's own (POSTHOG_API_HOST), never a setting, so
// the personal key can't be sent anywhere else.
type ApiSettings = {
  projectId: string;
  personalKey: string;
  fetch?: typeof fetch;
};

const REQUEST_TIMEOUT_MS = 10_000;

export function posthogApi({
  projectId,
  personalKey,
  fetch: fetchImpl = fetch,
}: ApiSettings): PosthogApi {
  return async (path, query = {}) => {
    const url = new URL(
      `/api/projects/${encodeURIComponent(projectId)}${path}`,
      POSTHOG_API_HOST,
    );
    for (const [name, value] of Object.entries(query)) {
      if (value !== undefined) url.searchParams.set(name, value);
    }
    const res = await fetchImpl(url, {
      headers: { Authorization: `Bearer ${personalKey}` },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) {
      // PostHog's own message ("Invalid API key", "permission denied"); the
      // key itself is never part of it.
      const detail = await res.text().catch(() => "");
      throw new Error(
        `PostHog answered ${res.status} for ${url.pathname}: ${detail.slice(0, 300)}`,
      );
    }
    return res.json();
  };
}

// How far back the tools look by default, and at most (7 days).
export const DEFAULT_MINUTES = 60;
export const MAX_MINUTES = 7 * 24 * 60;
export const MAX_EVENTS = 100;

type RawEvent = {
  event?: unknown;
  distinct_id?: unknown;
  timestamp?: unknown;
  properties?: Record<string, unknown>;
};

type RawDefinition = {
  name?: unknown;
  last_seen_at?: unknown;
};

// Drops PostHog's own properties: every name that starts with $.
export function withoutPosthogProperties(
  properties: Record<string, unknown> = {},
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(properties).filter(([name]) => !name.startsWith("$")),
  );
}

function results<T>(body: unknown): T[] {
  const list = (body as { results?: unknown } | null)?.results;
  return Array.isArray(list) ? (list as T[]) : [];
}

function json(value: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }],
  };
}

function text(value: string) {
  return { content: [{ type: "text" as const, text: value }] };
}

function failure(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return { content: [{ type: "text" as const, text: message }], isError: true };
}

const minutesInput = z
  .number()
  .int()
  .min(1)
  .max(MAX_MINUTES)
  .describe(`How many minutes back to look, 1 to ${MAX_MINUTES} (7 days)`);

export function posthogServer(
  api: PosthogApi,
  now: () => Date = () => new Date(),
): McpServer {
  const server = new McpServer({ name: "workbot-posthog", version: "1.0.0" });

  const since = (minutes: number) =>
    new Date(now().getTime() - minutes * 60_000).toISOString();

  // The newest events first, optionally one event name and one visitor.
  async function events(options: {
    event?: string;
    visitor?: string;
    minutes: number;
    limit: number;
  }) {
    const body = await api("/events/", {
      event: options.event,
      distinct_id: options.visitor,
      after: since(options.minutes),
      limit: String(options.limit),
      orderBy: JSON.stringify(["-timestamp"]),
    });
    return results<RawEvent>(body).map((e) => ({
      event: String(e.event),
      visitor: String(e.distinct_id),
      timestamp: String(e.timestamp),
      properties: withoutPosthogProperties(e.properties),
    }));
  }

  server.registerTool(
    "get-events",
    {
      title: "Get recent events",
      description: `Lists WorkBot's analytics events in PostHog, newest first: name, visitor (the anonymous visitor cookie), time and properties (PostHog's own $ properties removed). Filter by event name, by visitor, and by how many minutes back (default ${DEFAULT_MINUTES}).`,
      inputSchema: {
        event: z
          .string()
          .min(1)
          .optional()
          .describe("An event name, such as request_submitted"),
        visitor: z
          .string()
          .min(1)
          .optional()
          .describe("A visitor id (PostHog's distinct_id)"),
        minutes: minutesInput.optional(),
        limit: z
          .number()
          .int()
          .min(1)
          .max(MAX_EVENTS)
          .optional()
          .describe(
            `At most this many events, up to ${MAX_EVENTS} (default 20)`,
          ),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ event, visitor, minutes = DEFAULT_MINUTES, limit = 20 }) => {
      try {
        const found = await events({ event, visitor, minutes, limit });
        return json({ count: found.length, minutes, events: found });
      } catch (error) {
        return failure(error);
      }
    },
  );

  server.registerTool(
    "get-event-definitions",
    {
      title: "List the events PostHog knows",
      description:
        "Lists every custom event name PostHog has ever received for this project, with when it was last seen. PostHog's own events ($pageview, $autocapture...) are left out.",
      annotations: { readOnlyHint: true },
    },
    async () => {
      try {
        const body = await api("/event_definitions/", { limit: "200" });
        const all = results<RawDefinition>(body);
        const custom = all
          .map((d) => ({
            name: String(d.name),
            lastSeenAt: d.last_seen_at ? String(d.last_seen_at) : null,
          }))
          .filter((d) => !d.name.startsWith("$"))
          .sort((a, b) => a.name.localeCompare(b.name));
        return json({ count: custom.length, events: custom });
      } catch (error) {
        return failure(error);
      }
    },
  );

  server.registerTool(
    "check-event-fired",
    {
      title: "Check that an event fired",
      description:
        "Answers in one sentence whether PostHog captured an event in the last N minutes (default 15), and when the latest one was.",
      inputSchema: {
        event: z.string().min(1).describe("The event name to look for"),
        minutes: minutesInput.optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ event, minutes = 15 }) => {
      try {
        const [latest] = await events({ event, minutes, limit: 1 });
        if (!latest) {
          return text(
            `${event} was not captured in the last ${minutes} minutes.`,
          );
        }
        const at = Date.parse(latest.timestamp);
        let when = "at an unknown time";
        if (!Number.isNaN(at)) {
          const ago = Math.max(0, Math.round((now().getTime() - at) / 60_000));
          when = `${ago} minute${ago === 1 ? "" : "s"} ago (${latest.timestamp})`;
        }
        return text(
          `${event} was captured in the last ${minutes} minutes: the latest, ${when}.`,
        );
      } catch (error) {
        return failure(error);
      }
    },
  );

  return server;
}
