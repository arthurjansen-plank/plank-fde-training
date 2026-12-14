import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { WorkRequest } from "@/lib/request-model";

import { StatusButtons } from "../status-buttons";

vi.mock("../actions", () => ({ changeStatus: vi.fn() }));

const request: WorkRequest = {
  id: "00000000-0000-4000-8000-000000000001",
  title: "Order laptops",
  details: "",
  team: "finance",
  priority: "medium",
  status: "in_progress",
  createdAt: "2026-12-07T10:00:00.000Z",
};

describe("StatusButtons", () => {
  it("shows one button for each status the request can move to", () => {
    const markup = renderToStaticMarkup(<StatusButtons request={request} />);
    expect(markup.match(/<form/g)).toHaveLength(2);
    expect(markup).toMatch(/data-status="open"[^>]*>Open</);
    expect(markup).toMatch(/data-status="done"[^>]*>Done</);
  });

  it("offers no button for the current status", () => {
    const markup = renderToStaticMarkup(<StatusButtons request={request} />);
    expect(markup).not.toContain('data-status="in_progress"');
  });
});
