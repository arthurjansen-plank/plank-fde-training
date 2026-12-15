import { refresh } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { investigate, type Investigation } from "@/lib/investigate";
import { latestReport } from "@/lib/reports";
import { clearRequests, createRequest, getRequest } from "@/lib/requests";

import { changeStatus, investigateRequest } from "../actions";

// refresh() only works inside a real Server Action, so the tests replace it.
vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/cache")>()),
  refresh: vi.fn(),
}));

// The analyst is tested on its own (investigate.test.ts); here it answers
// at once, so the test checks only what the action does with the result.
vi.mock("@/lib/investigate", () => ({ investigate: vi.fn() }));

const RESULT = {
  report: "No: a team lead approves it [policies/refunds#who-can-refund-what].",
  findings: [
    {
      text: "Support agents can refund up to US$200 per order without approval.",
      source: "policies/refunds#who-can-refund-what",
    },
  ],
  total: 0.0052,
  run: { stopped: "answered" },
} as unknown as Investigation;

describe("changeStatus", () => {
  beforeEach(async () => {
    await clearRequests();
    vi.mocked(refresh).mockClear();
  });

  it("moves the request to the new status, then refreshes the page", async () => {
    const request = await createRequest({
      title: "Order laptops",
      team: "finance",
    });
    await changeStatus(request.id, "in_progress");
    expect((await getRequest(request.id))?.status).toBe("in_progress");
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("ignores an unknown status", async () => {
    const request = await createRequest({
      title: "Order laptops",
      team: "finance",
    });
    await changeStatus(request.id, "archived");
    expect((await getRequest(request.id))?.status).toBe("open");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("ignores an id that is not a request", async () => {
    await changeStatus("00000000-0000-4000-8000-000000000000", "done");
    await changeStatus("not-an-id", "done");
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe("investigateRequest", () => {
  beforeEach(async () => {
    await clearRequests();
    vi.mocked(refresh).mockClear();
    vi.mocked(investigate).mockReset().mockResolvedValue(RESULT);
  });

  it("asks the analyst the request's title and details, files the report and refreshes the page", async () => {
    const request = await createRequest({
      title: "Can support refund $250?",
      details: "Order 88213, a printer returned opened.",
      team: "support",
    });
    expect(await investigateRequest(request.id)).toBeUndefined();

    expect(investigate).toHaveBeenCalledOnce();
    const [question, models] = vi.mocked(investigate).mock.calls[0];
    expect(question).toBe(
      "Can support refund $250?\n\nOrder 88213, a printer returned opened.",
    );
    // The analyst on the chat's model, the specialists on the small one.
    expect(models.analyst).not.toBe(models.specialist);

    const report = await latestReport(request.id);
    expect(report).toMatchObject({
      report: RESULT.report,
      findings: RESULT.findings,
      dollars: 0.0052,
    });
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("files a new report each time, so the page shows the latest", async () => {
    const request = await createRequest({
      title: "Can support refund $250?",
      team: "support",
    });
    await investigateRequest(request.id);
    vi.mocked(investigate).mockResolvedValue({
      ...RESULT,
      report: "Second run.",
    });
    await investigateRequest(request.id);
    expect(vi.mocked(investigate).mock.calls[1][0]).toBe(
      "Can support refund $250?",
    );
    expect((await latestReport(request.id))?.report).toBe("Second run.");
  });

  it("runs at most 3 times an hour on one request, and says so", async () => {
    const request = await createRequest({
      title: "Can support refund $250?",
      team: "support",
    });
    for (let i = 0; i < 3; i += 1) await investigateRequest(request.id);
    vi.mocked(refresh).mockClear();
    expect(await investigateRequest(request.id)).toMatch(
      /^A request can be investigated 3 times an hour\. Try again in \d+ min\.$/,
    );
    expect(investigate).toHaveBeenCalledTimes(3);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("says the run failed, and files nothing, when the analyst throws", async () => {
    const request = await createRequest({
      title: "Can support refund $250?",
      team: "support",
    });
    vi.mocked(investigate).mockRejectedValue(new Error("Overloaded"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await investigateRequest(request.id)).toMatch(
      /investigation failed, and no report was filed/,
    );
    expect(await latestReport(request.id)).toBeUndefined();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("ignores an id that is not a request", async () => {
    for (const id of ["00000000-0000-4000-8000-000000000000", "not-an-id"]) {
      expect(await investigateRequest(id)).toBe(
        "This request no longer exists.",
      );
    }
    expect(investigate).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });
});
