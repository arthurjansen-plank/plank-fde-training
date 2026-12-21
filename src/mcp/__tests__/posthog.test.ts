import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  MAX_MINUTES,
  posthogApi,
  posthogServer,
  withoutPosthogProperties,
} from "../posthog";

// The server runs over the real API client (posthogApi) with a fake fetch,
// so the tests see the exact URLs and headers that would go to PostHog. An
// SDK Client talks to it over in-memory transports, as Claude Code would.

const NOW = new Date("2026-12-08T15:30:00.000Z");
const KEY = "phx_secret_personal_key";

// What the fake PostHog answers, by path.
let answers: Record<string, unknown>;
let status = 200;
const fetchMock = vi.fn<typeof fetch>(async (input) => {
  const path = new URL(String(input)).pathname;
  const body = answers[path] ?? { results: [] };
  return new Response(JSON.stringify(body), { status });
});

const sentUrls = () =>
  fetchMock.mock.calls.map(([url]) => new URL(String(url)));

async function connect() {
  const api = posthogApi({
    projectId: "4242",
    personalKey: KEY,
    fetch: fetchMock,
  });
  const client = new Client({ name: "test", version: "1.0.0" });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await posthogServer(api, () => NOW).connect(serverSide);
  await client.connect(clientSide);
  return client;
}

async function call(name: string, args: Record<string, unknown> = {}) {
  const client = await connect();
  const result = await client.callTool({ name, arguments: args });
  await client.close();
  const [first] = result.content as { text: string }[];
  return { isError: result.isError === true, text: first.text };
}

// An event as PostHog returns it, with its own $ properties mixed in.
function rawEvent(event: string, minutesAgo: number, extra = {}) {
  return {
    id: crypto.randomUUID(),
    event,
    distinct_id: "6f1c2a7e-0000-4000-8000-00000000f00d",
    timestamp: new Date(NOW.getTime() - minutesAgo * 60_000).toISOString(),
    properties: {
      requestId: "5a135c56-b86e-4bd1-acb9-977ddc10cd68",
      ...extra,
      $lib: "web",
      $ip: "203.0.113.7",
      $process_person_profile: false,
      $geoip_city_name: "São Paulo",
    },
  };
}

beforeEach(() => {
  answers = {};
  status = 200;
  fetchMock.mockClear();
});

describe("the PostHog MCP server", () => {
  it("offers exactly its three read-only tools", async () => {
    const client = await connect();
    const { tools } = await client.listTools();
    await client.close();
    expect(tools.map((t) => t.name).sort()).toEqual([
      "check-event-fired",
      "get-event-definitions",
      "get-events",
    ]);
    expect(tools.every((t) => t.annotations?.readOnlyHint)).toBe(true);
  });

  describe("get-events", () => {
    it("builds the events URL from the filters, with the key only in the header", async () => {
      await call("get-events", {
        event: "request_submitted",
        visitor: "6f1c2a7e-0000-4000-8000-00000000f00d",
        minutes: 30,
        limit: 5,
      });
      const [url] = sentUrls();
      expect(url.origin + url.pathname).toBe(
        "https://us.posthog.com/api/projects/4242/events/",
      );
      expect(Object.fromEntries(url.searchParams)).toEqual({
        event: "request_submitted",
        distinct_id: "6f1c2a7e-0000-4000-8000-00000000f00d",
        after: "2026-12-08T15:00:00.000Z",
        limit: "5",
        orderBy: '["-timestamp"]',
      });
      const init = fetchMock.mock.calls[0][1] as RequestInit;
      expect(init.headers).toEqual({ Authorization: `Bearer ${KEY}` });
      expect(url.href).not.toContain(KEY);
    });

    it("leaves out the filters not given, and looks back an hour by default", async () => {
      await call("get-events");
      const params = Object.fromEntries(sentUrls()[0].searchParams);
      expect(params).toEqual({
        after: "2026-12-08T14:30:00.000Z",
        limit: "20",
        orderBy: '["-timestamp"]',
      });
    });

    it("returns each event's name, visitor, time and WorkBot's own properties only", async () => {
      answers["/api/projects/4242/events/"] = {
        results: [rawEvent("request_submitted", 2, { team: "finance" })],
      };
      const { text } = await call("get-events");
      expect(JSON.parse(text)).toEqual({
        count: 1,
        minutes: 60,
        events: [
          {
            event: "request_submitted",
            visitor: "6f1c2a7e-0000-4000-8000-00000000f00d",
            timestamp: "2026-12-08T15:28:00.000Z",
            properties: {
              requestId: "5a135c56-b86e-4bd1-acb9-977ddc10cd68",
              team: "finance",
            },
          },
        ],
      });
      expect(text).not.toContain("$");
      expect(text).not.toContain("203.0.113.7"); // PostHog's $ip
    });

    it("refuses a window beyond 7 days before calling PostHog", async () => {
      const { isError } = await call("get-events", {
        minutes: MAX_MINUTES + 1,
      });
      expect(isError).toBe(true);
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe("get-event-definitions", () => {
    it("lists the custom event names, sorted, without PostHog's own", async () => {
      answers["/api/projects/4242/event_definitions/"] = {
        results: [
          { name: "request_viewed", last_seen_at: "2026-12-08T15:20:00Z" },
          { name: "$pageview", last_seen_at: "2026-12-08T15:21:00Z" },
          { name: "request_form_viewed", last_seen_at: null },
        ],
      };
      const { text } = await call("get-event-definitions");
      expect(sentUrls()[0].pathname).toBe(
        "/api/projects/4242/event_definitions/",
      );
      expect(JSON.parse(text)).toEqual({
        count: 2,
        events: [
          { name: "request_form_viewed", lastSeenAt: null },
          { name: "request_viewed", lastSeenAt: "2026-12-08T15:20:00Z" },
        ],
      });
    });
  });

  describe("check-event-fired", () => {
    it("says when the latest one was, in one sentence", async () => {
      answers["/api/projects/4242/events/"] = {
        results: [rawEvent("request_status_changed", 3)],
      };
      const { text } = await call("check-event-fired", {
        event: "request_status_changed",
      });
      expect(text).toBe(
        "request_status_changed was captured in the last 15 minutes: the latest, 3 minutes ago (2026-12-08T15:27:00.000Z).",
      );
      expect(Object.fromEntries(sentUrls()[0].searchParams)).toMatchObject({
        event: "request_status_changed",
        after: "2026-12-08T15:15:00.000Z",
        limit: "1",
      });
    });

    it.each([undefined, "not a date"])(
      "says the time is unknown when the event has none (%s)",
      async (timestamp) => {
        answers["/api/projects/4242/events/"] = {
          results: [{ ...rawEvent("request_edited", 3), timestamp }],
        };
        const { text } = await call("check-event-fired", {
          event: "request_edited",
        });
        expect(text).not.toContain("NaN");
        expect(text).toBe(
          "request_edited was captured in the last 15 minutes: the latest, at an unknown time.",
        );
      },
    );

    it("says plainly when it did not fire", async () => {
      const { text } = await call("check-event-fired", {
        event: "request_edited",
        minutes: 5,
      });
      expect(text).toBe(
        "request_edited was not captured in the last 5 minutes.",
      );
    });
  });

  it("passes PostHog's error on, without the key", async () => {
    status = 401;
    answers["/api/projects/4242/events/"] = {
      detail: "Invalid personal API key.",
    };
    const { isError, text } = await call("get-events");
    expect(isError).toBe(true);
    expect(text).toContain("PostHog answered 401");
    expect(text).toContain("Invalid personal API key.");
    expect(text).not.toContain(KEY);
  });
});

describe("withoutPosthogProperties", () => {
  it("keeps only the properties that don't start with $", () => {
    expect(
      withoutPosthogProperties({
        requestId: "r1",
        $lib: "web",
        team: "support",
      }),
    ).toEqual({ requestId: "r1", team: "support" });
    expect(withoutPosthogProperties(undefined)).toEqual({});
  });
});
