import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { Status, WorkRequest } from "@/lib/request-model";

import { countByStatus, Overview } from "../overview";

function request(n: number, status: Status = "open"): WorkRequest {
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    title: `Request ${n}`,
    details: "",
    team: "support",
    priority: "medium",
    status,
    createdAt: "2026-12-07T10:00:00.000Z",
  };
}

describe("countByStatus", () => {
  it("counts every status, including the ones with no requests", () => {
    expect(countByStatus([request(1), request(2), request(3, "done")])).toEqual(
      [
        { status: "open", count: 2 },
        { status: "in_progress", count: 0 },
        { status: "done", count: 1 },
      ],
    );
  });
});

describe("Overview", () => {
  it("shows one card per status with its count", () => {
    const markup = renderToStaticMarkup(
      <Overview requests={[request(1), request(2, "in_progress")]} />,
    );
    expect(markup.match(/data-status="/g)).toHaveLength(3);
    expect(markup).toMatch(/data-status="open"[\s\S]*?>Open<[\s\S]*?>1</);
    expect(markup).toMatch(
      /data-status="in_progress"[\s\S]*?>In progress<[\s\S]*?>1</,
    );
    expect(markup).toMatch(/data-status="done"[\s\S]*?>Done<[\s\S]*?>0</);
  });

  it("links each status card to the list filtered by it", () => {
    const markup = renderToStaticMarkup(<Overview requests={[]} />);
    expect(markup).toContain('href="/requests?status=open"');
    expect(markup).toContain('href="/requests?status=in_progress"');
    expect(markup).toContain('href="/requests?status=done"');
  });

  it("lists only the 5 latest requests", () => {
    const requests = [7, 6, 5, 4, 3, 2, 1].map((n) => request(n));
    const markup = renderToStaticMarkup(<Overview requests={requests} />);
    expect(markup).toContain("Request 7");
    expect(markup).toContain("Request 3");
    expect(markup).not.toContain("Request 2");
  });

  it("shows zero counts and the empty state with no requests", () => {
    const markup = renderToStaticMarkup(<Overview requests={[]} />);
    expect(markup).toContain("No requests yet");
    expect(markup.match(/tabular-nums">0</g)).toHaveLength(3);
  });
});
