import { beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/cache")>()),
  refresh,
}));

const github = vi.hoisted(() => ({
  githubEnabled: vi.fn(),
  githubRepo: vi.fn(),
  githubConnect: vi.fn(),
}));
vi.mock("@/lib/github", () => github);

const pullTickets = vi.hoisted(() => vi.fn());
vi.mock("@/lib/tickets", () => ({ pullTickets }));

// The hourly cap lives in the module, so each test loads it fresh.
let actions: typeof import("../actions");
beforeEach(async () => {
  vi.resetModules();
  actions = await import("../actions");
  refresh.mockReset();
  pullTickets.mockReset().mockResolvedValue(2);
  github.githubEnabled.mockReset().mockReturnValue(true);
  github.githubRepo.mockReset().mockReturnValue({ owner: "acme", repo: "it" });
  github.githubConnect
    .mockReset()
    .mockResolvedValue({ call: vi.fn(), close: vi.fn() });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("syncNow", () => {
  it("says how to set a repository", async () => {
    github.githubEnabled.mockReturnValue(false);
    const message = await actions.syncNow(undefined);
    expect(message).toContain("GITHUB_REPO");
    expect(pullTickets).not.toHaveBeenCalled();
  });

  it("pulls and refreshes", async () => {
    const message = await actions.syncNow(undefined);
    expect(pullTickets).toHaveBeenCalledTimes(1);
    expect(pullTickets.mock.calls[0][1]).toEqual({ owner: "acme", repo: "it" });
    expect(refresh).toHaveBeenCalled();
    expect(message).toBe("Pulled 2 changes.");
  });

  it("says one change in the singular", async () => {
    pullTickets.mockResolvedValue(1);
    expect(await actions.syncNow(undefined)).toBe("Pulled 1 change.");
  });

  it("reports a failed pull", async () => {
    github.githubConnect.mockRejectedValue(new Error("unauthorized"));
    const message = await actions.syncNow(undefined);
    expect(message).toBe("The pull failed: unauthorized");
    expect(pullTickets).not.toHaveBeenCalled();
  });

  it("allows 12 an hour", async () => {
    for (let n = 0; n < 12; n += 1) {
      expect(await actions.syncNow(undefined)).toMatch(/^Pulled/);
    }
    const refused = await actions.syncNow(undefined);
    expect(refused).toMatch(/^Too many pulls/);
    expect(pullTickets).toHaveBeenCalledTimes(12);
  });
});
