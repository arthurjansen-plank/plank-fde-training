import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { RequestFilters, requestsHref } from "../request-filters";

describe("requestsHref", () => {
  it("is /requests with no filters", () => {
    expect(requestsHref({})).toBe("/requests");
  });

  it("puts the team and status in the query", () => {
    expect(requestsHref({ team: "finance" })).toBe("/requests?team=finance");
    expect(requestsHref({ team: "support", status: "in_progress" })).toBe(
      "/requests?team=support&status=in_progress",
    );
  });
});

describe("RequestFilters", () => {
  it("shows a link for every team and status, plus the two 'All' links", () => {
    const markup = renderToStaticMarkup(<RequestFilters filters={{}} />);
    for (const label of [
      "All teams",
      "Operations",
      "Finance",
      "Support",
      "All statuses",
      "Open",
      "In progress",
      "Done",
    ]) {
      expect(markup).toContain(`>${label}<`);
    }
    expect(markup.match(/aria-current="page"/g)).toHaveLength(2);
  });

  it("keeps the other filter in each link and marks the active ones", () => {
    const markup = renderToStaticMarkup(
      <RequestFilters filters={{ team: "finance", status: "done" }} />,
    );
    // Picking a status keeps the team, picking a team keeps the status.
    expect(markup).toContain('href="/requests?team=finance&amp;status=open"');
    expect(markup).toContain('href="/requests?team=support&amp;status=done"');
    // "All" clears only its own filter.
    expect(markup).toContain('href="/requests?status=done"');
    expect(markup).toContain('href="/requests?team=finance"');
    expect(markup).toMatch(/aria-current="page"[^>]*>Finance</);
    expect(markup).toMatch(/aria-current="page"[^>]*>Done</);
  });
});
