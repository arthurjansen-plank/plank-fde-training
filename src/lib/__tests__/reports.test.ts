import { describe, expect, it } from "vitest";

import { latestReport, saveReport } from "@/lib/reports";
import { clearRequests, createRequest } from "@/lib/requests";

// The table runs on the in-memory Postgres (PGlite) of vitest.config.mts.

const FINDINGS = [
  {
    text: "Support agents can refund up to US$200 per order without approval.",
    source: "policies/refunds#who-can-refund-what",
  },
  {
    text: "Example Domain is for documentation.",
    source: "https://example.com",
  },
];

const newRequest = () =>
  createRequest({ title: "Can support refund $250?", team: "support" });

describe("reports", () => {
  it("returns the latest report, with its findings parsed", async () => {
    const request = await newRequest();
    await saveReport(request.id, {
      report: "First run.",
      findings: [],
      dollars: 0.01,
    });
    const saved = await saveReport(request.id, {
      report:
        "No: a team lead approves it [policies/refunds#who-can-refund-what].",
      findings: FINDINGS,
      dollars: 0.0052,
    });

    const latest = await latestReport(request.id);
    expect(latest).toEqual(saved);
    expect(latest?.report).toMatch(/^No: a team lead/);
    expect(latest?.findings).toEqual(FINDINGS);
    expect(latest?.dollars).toBe(0.0052);
    expect(latest?.createdAt).toBeInstanceOf(Date);
  });

  it("has no report for a request that was never investigated, or an id that isn't one", async () => {
    const request = await newRequest();
    expect(await latestReport(request.id)).toBeUndefined();
    expect(await latestReport("not-an-id")).toBeUndefined();
  });

  it("keeps each request's reports apart", async () => {
    const a = await newRequest();
    const b = await newRequest();
    await saveReport(a.id, { report: "About A.", findings: [], dollars: 0 });
    await saveReport(b.id, { report: "About B.", findings: [], dollars: 0 });
    expect((await latestReport(a.id))?.report).toBe("About A.");
    expect((await latestReport(b.id))?.report).toBe("About B.");
  });

  it("refuses a report on a request that doesn't exist", async () => {
    await expect(
      saveReport("00000000-0000-4000-8000-000000000000", {
        report: "Orphan.",
        findings: [],
        dollars: 0,
      }),
    ).rejects.toThrow();
  });

  it("deletes a request's reports with the request", async () => {
    const request = await newRequest();
    const report = await saveReport(request.id, {
      report: "Gone soon.",
      findings: FINDINGS,
      dollars: 0.001,
    });
    await clearRequests();
    expect(await latestReport(request.id)).toBeUndefined();
    expect(report.requestId).toBe(request.id);
  });
});
