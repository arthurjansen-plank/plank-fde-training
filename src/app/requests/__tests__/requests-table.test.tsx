import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { WorkRequest } from "@/lib/request-model";

import { RequestsTable } from "../requests-table";

const request = (overrides: Partial<WorkRequest>): WorkRequest => ({
  id: "00000000-0000-4000-8000-000000000001",
  title: "Renew the office lease",
  details: "",
  team: "operations",
  priority: "high",
  status: "open",
  createdAt: "2026-12-07T10:00:00.000Z",
  ...overrides,
});

describe("RequestsTable", () => {
  it("shows an empty state that links to the form when there are no requests", () => {
    const markup = renderToStaticMarkup(<RequestsTable requests={[]} />);
    expect(markup).toContain("No requests yet");
    expect(markup).toContain('href="/requests/new"');
    expect(markup).not.toContain("<table");
  });

  it("says nothing matches, with a link to clear the filters, when a filtered list is empty", () => {
    const markup = renderToStaticMarkup(
      <RequestsTable requests={[]} filtered />,
    );
    expect(markup).toContain("No requests match these filters");
    expect(markup).toContain('href="/requests"');
    expect(markup).not.toContain("No requests yet");
  });

  it("lists the requests in the order given, as table rows", () => {
    const markup = renderToStaticMarkup(
      <RequestsTable
        requests={[
          request({
            id: "00000000-0000-4000-8000-000000000002",
            title: "Newer",
          }),
          request({ title: "Older" }),
        ]}
      />,
    );
    expect(markup).toContain("<table");
    expect(markup.indexOf("Newer")).toBeLessThan(markup.indexOf("Older"));
  });

  it("shows the team and badges for priority and status", () => {
    const markup = renderToStaticMarkup(
      <RequestsTable
        requests={[
          request({ team: "finance", priority: "low", status: "in_progress" }),
        ]}
      />,
    );
    expect(markup).toContain("Finance");
    expect(markup).toContain(">Low<");
    expect(markup).toContain(">In progress<");
    expect(markup).toContain('data-slot="badge"');
  });

  it("links each title to its request's page", () => {
    const markup = renderToStaticMarkup(
      <RequestsTable requests={[request({})]} />,
    );
    expect(markup).toMatch(
      /href="\/requests\/00000000-0000-4000-8000-000000000001"[^>]*>Renew the office lease</,
    );
  });
});
