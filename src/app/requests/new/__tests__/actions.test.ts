import { beforeEach, describe, expect, it } from "vitest";

import { clearRequests, listRequests } from "@/lib/requests";

import { fileRequest } from "../actions";

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

describe("fileRequest", () => {
  beforeEach(async () => {
    await clearRequests();
  });

  it("returns an error for each invalid field, and the values typed", async () => {
    const state = await fileRequest(
      {},
      form({ title: "ab", details: "Soon", team: "", priority: "medium" }),
    );
    expect(state.errors?.title?.[0]).toMatch(/at least 3/);
    expect(state.errors?.team?.[0]).toBe("Choose a team");
    expect(state.errors?.details).toBeUndefined();
    expect(state.values).toEqual({
      title: "ab",
      details: "Soon",
      priority: "medium",
    });
    expect(await listRequests()).toEqual([]);
  });

  it("files a valid request, then redirects to the list", async () => {
    await expect(
      fileRequest(
        {},
        form({ title: " Book a venue ", team: "operations", priority: "low" }),
      ),
    ).rejects.toMatchObject({
      digest: expect.stringContaining("NEXT_REDIRECT;replace;/requests;"),
    });

    const [request] = await listRequests();
    expect(request).toMatchObject({
      title: "Book a venue",
      team: "operations",
      priority: "low",
      status: "open",
    });
  });
});
