import { refresh } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { clearRequests, createRequest, getRequest } from "@/lib/requests";

import { changeStatus } from "../actions";

// refresh() only works inside a real Server Action, so the tests replace it.
vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/cache")>()),
  refresh: vi.fn(),
}));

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
