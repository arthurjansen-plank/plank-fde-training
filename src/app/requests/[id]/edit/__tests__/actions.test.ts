import { beforeEach, describe, expect, it, vi } from "vitest";

const tracked = vi.hoisted(() => [] as unknown[][]);
vi.mock("@/lib/analytics", () => ({
  track: vi.fn(async (...args: unknown[]) => {
    tracked.push(args);
  }),
}));

import { clearRequests, createRequest, getRequest } from "@/lib/requests";

import { editRequest } from "../actions";

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

const original = {
  title: "Renew the office lease",
  details: "Expires in March.",
  team: "operations",
  priority: "high",
} as const;

describe("editRequest", () => {
  beforeEach(async () => {
    await clearRequests();
    tracked.length = 0;
  });

  it("saves the changes, then goes back to the request's page", async () => {
    const request = await createRequest(original);
    await expect(
      editRequest(
        request.id,
        {},
        form({
          title: " Renew for 2 years ",
          team: "finance",
          priority: "low",
        }),
      ),
    ).rejects.toMatchObject({
      digest: expect.stringContaining(
        `NEXT_REDIRECT;replace;/requests/${request.id};`,
      ),
    });
    expect(await getRequest(request.id)).toMatchObject({
      title: "Renew for 2 years",
      details: "", // an empty box clears the details
      team: "finance",
      priority: "low",
      status: "open", // the status is changed with its own buttons
    });
    expect(tracked).toEqual([
      ["request_edited", { requestId: request.id, team: "finance" }],
    ]);
  });

  it("returns the errors and what was typed, and changes nothing", async () => {
    const request = await createRequest(original);
    const state = await editRequest(
      request.id,
      {},
      form({ title: "ab", details: "New", team: "", priority: "low" }),
    );
    expect(state.errors?.title?.[0]).toMatch(/at least 3/);
    expect(state.errors?.team?.[0]).toBe("Choose a team");
    expect(state.values).toEqual({
      title: "ab",
      details: "New",
      priority: "low",
    });
    expect(await getRequest(request.id)).toEqual(request);
    expect(tracked).toEqual([]);
  });

  it("sends an unknown or malformed id back to the list, and changes nothing", async () => {
    const request = await createRequest(original);
    for (const id of ["00000000-0000-4000-8000-000000000999", "nope"]) {
      await expect(
        editRequest(id, {}, form({ title: "Hijack", team: "support" })),
      ).rejects.toMatchObject({
        digest: expect.stringContaining("NEXT_REDIRECT;replace;/requests;"),
      });
    }
    expect(await getRequest(request.id)).toEqual(request);
    expect(tracked).toEqual([]);
  });
});
