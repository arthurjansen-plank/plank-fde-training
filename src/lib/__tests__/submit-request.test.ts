import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it } from "vitest";

import { POST } from "@/app/api/requests/route";
import { clearRequests, listRequests } from "@/lib/requests";

import { submitRequest } from "../submit-request";

// The browser's fetch, routed to the real POST /api/requests handler and the
// in-memory Postgres, so a filed request can be read back.
const toRoute: typeof fetch = async (input, init) =>
  POST(
    new NextRequest(
      new Request(new URL(String(input), "http://localhost"), init),
    ),
  );

describe("submitRequest", () => {
  beforeEach(async () => {
    await clearRequests();
  });

  it("files the form's values and the request is on the list", async () => {
    const result = await submitRequest(
      {
        title: "Laptop for a new hire",
        details: "Starts on Monday.",
        team: "support",
        priority: "high",
      },
      toRoute,
    );
    expect(result).toMatchObject({ ok: true });
    expect(result.message).toContain("Laptop for a new hire");
    expect(result.message).toContain("the support team");

    const [filed] = await listRequests();
    expect(filed).toMatchObject({
      id: result.id,
      title: "Laptop for a new hire",
      team: "support",
      priority: "high",
      status: "open",
    });
  });

  it("fills in the defaults for details and priority left empty", async () => {
    const result = await submitRequest(
      {
        title: "Order paper",
        details: null,
        team: "operations",
        priority: null,
      },
      toRoute,
    );
    expect(result.ok).toBe(true);
    const [filed] = await listRequests();
    expect(filed).toMatchObject({ details: "", priority: "medium" });
  });

  it("says what is wrong before sending a form that is not valid", async () => {
    let sent = false;
    const result = await submitRequest({ title: "x", team: "support" }, () => {
      sent = true;
      return Promise.reject(new Error("not called"));
    });
    expect(result).toEqual({
      ok: false,
      message: "Title needs at least 3 characters",
    });
    expect(sent).toBe(false);
  });

  it("rejects a team the request model doesn't know", async () => {
    const result = await submitRequest(
      { title: "Fix the printer", team: "marketing" },
      toRoute,
    );
    expect(result.ok).toBe(false);
    expect(await listRequests()).toEqual([]);
  });

  it("reports the server's issue when it answers 400", async () => {
    const result = await submitRequest(
      { title: "Fix the printer", team: "support" },
      async () =>
        Response.json(
          {
            error: "Invalid request",
            issues: [{ path: ["title"], message: "Title is taken" }],
          },
          { status: 400 },
        ),
    );
    expect(result).toEqual({ ok: false, message: "Title is taken" });
  });

  it("never throws when the server doesn't answer", async () => {
    const result = await submitRequest(
      { title: "Fix the printer", team: "support" },
      () => Promise.reject(new TypeError("Failed to fetch")),
    );
    expect(result.ok).toBe(false);
    expect(result.message).toContain("did not answer");
  });

  it("says the answer was unreadable when a 201 body is not a request", async () => {
    const result = await submitRequest(
      { title: "Fix the printer", team: "support" },
      async () => Response.json({}, { status: 201 }),
    );
    expect(result.ok).toBe(false);
    expect(result.message).toContain("requests list");
  });
});
