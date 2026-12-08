import { renderToReadableStream } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The whole intake funnel, through the real actions and pages, on the
// in-memory database: open the form, file a request, open it, change its
// status. Only the request (cookie), after() and PostHog are stand-ins.

const state = vi.hoisted(() => ({
  pending: [] as (() => Promise<void> | void)[],
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "visitor"
        ? { name, value: "6f1c2a7e-0000-4000-8000-00000000f00d" }
        : undefined,
  }),
}));

vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: (callback: () => Promise<void> | void) => {
    state.pending.push(callback);
  },
  connection: async () => {},
}));

vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/cache")>()),
  io: async () => {},
  refresh: () => {},
}));

vi.mock("@/lib/config", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/config")>();
  return {
    ...actual,
    config: {
      ...actual.config,
      posthog: { key: "phc_test", host: "https://ph.example.com" },
    },
  };
});

import { changeStatus } from "@/app/requests/[id]/actions";
import RequestPage from "@/app/requests/[id]/page";
import { fileRequest } from "@/app/requests/new/actions";
import NewRequestPage from "@/app/requests/new/page";
import { clearRequests, listRequests } from "@/lib/requests";

const fetchMock = vi.fn<typeof fetch>(async () => new Response("{}"));

async function render(node: React.ReactNode) {
  const stream = await renderToReadableStream(node);
  await stream.allReady;
  return new Response(stream).text();
}

async function sentEvents() {
  for (const callback of state.pending.splice(0)) await callback();
  return fetchMock.mock.calls.map(([, init]) =>
    JSON.parse(String((init as RequestInit).body)),
  );
}

// The props Next.js passes the detail page.
function detailProps(id: string) {
  return { params: Promise.resolve({ id }), searchParams: Promise.resolve({}) };
}

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

// What someone typed: none of it may reach analytics.
const TYPED = {
  title: "Salary review for Ana Souza",
  details: "Her email is ana.souza@example.com, phone 555-0199.",
};

describe("the intake funnel", () => {
  beforeEach(async () => {
    await clearRequests();
    state.pending.length = 0;
    fetchMock.mockClear();
    vi.stubGlobal("fetch", fetchMock);
  });

  it("records the 4 steps in order, for one visitor, each naming its request", async () => {
    await render(<NewRequestPage />);

    await expect(
      fileRequest({}, form({ ...TYPED, team: "finance", priority: "high" })),
    ).rejects.toThrow(); // redirect() to /requests throws, as in Next.js
    const [request] = await listRequests();

    await render(<RequestPage {...detailProps(request.id)} />);
    await changeStatus(request.id, "in_progress");

    const events = await sentEvents();
    expect(events.map((e) => e.event)).toEqual([
      "request_form_viewed",
      "request_submitted",
      "request_viewed",
      "request_status_changed",
    ]);
    expect(new Set(events.map((e) => e.distinct_id))).toEqual(
      new Set(["6f1c2a7e-0000-4000-8000-00000000f00d"]),
    );
    for (const event of events.slice(1)) {
      expect(event.properties.requestId).toBe(request.id);
    }
    expect(events[1].properties.team).toBe("finance");
    expect(events[3].properties.status).toBe("in_progress");
  });

  it("sends nothing anyone typed: no title, details, names, emails or phones", async () => {
    await fileRequest({}, form({ ...TYPED, team: "support" })).catch(() => {});
    const [request] = await listRequests();
    await render(<RequestPage {...detailProps(request.id)} />);
    await changeStatus(request.id, "done");

    const payload = JSON.stringify(await sentEvents());
    for (const fragment of [
      "Salary",
      "Ana",
      "Souza",
      "ana.souza",
      "555-0199",
    ]) {
      expect(payload).not.toContain(fragment);
    }
  });

  it("records nothing for a form with errors, an unknown request or a refused status", async () => {
    await fileRequest({}, form({ title: "ab", team: "" }));
    await render(
      <RequestPage {...detailProps("00000000-0000-4000-8000-000000000999")} />,
    ).catch(() => {}); // notFound()
    await changeStatus("00000000-0000-4000-8000-000000000999", "done");
    await changeStatus("not-a-uuid", "lost");
    expect(await sentEvents()).toEqual([]);
  });
});
