import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { WorkRequest } from "@/lib/request-model";

import { RequestDetail } from "../request-detail";

const request: WorkRequest = {
  id: "00000000-0000-4000-8000-000000000001",
  title: "Renew the office lease",
  details: "Expires in March.\nCall the landlord first.",
  team: "finance",
  priority: "high",
  status: "in_progress",
  createdAt: "2026-12-07T10:00:00.000Z",
};

describe("RequestDetail", () => {
  it("shows the title and the full details", () => {
    const markup = renderToStaticMarkup(<RequestDetail request={request} />);
    expect(markup).toContain("<h1");
    expect(markup).toContain("Renew the office lease");
    expect(markup).toContain("Expires in March.\nCall the landlord first.");
  });

  it("shows badges for team, priority and status", () => {
    const markup = renderToStaticMarkup(<RequestDetail request={request} />);
    expect(markup).toMatch(/data-badge="team"[^>]*>Finance</);
    expect(markup).toContain(">High<");
    expect(markup).toContain(">In progress<");
  });

  it("shows when it was filed, in UTC", () => {
    const markup = renderToStaticMarkup(<RequestDetail request={request} />);
    expect(markup).toContain("Filed Dec 7, 2026, 10:00 AM UTC");
  });

  it("says so when there are no details", () => {
    const markup = renderToStaticMarkup(
      <RequestDetail request={{ ...request, details: "" }} />,
    );
    expect(markup).toContain("No details given.");
  });
});
