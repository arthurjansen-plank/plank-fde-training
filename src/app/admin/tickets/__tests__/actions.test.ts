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
const reconcileTickets = vi.hoisted(() => vi.fn());
vi.mock("@/lib/tickets", () => ({ pullTickets, reconcileTickets }));

// The hourly cap lives in the module, so each test loads it fresh.
let actions: typeof import("../actions");
beforeEach(async () => {
  vi.resetModules();
  actions = await import("../actions");
  refresh.mockReset();
  pullTickets.mockReset().mockResolvedValue(2);
  reconcileTickets.mockReset().mockResolvedValue({ missed: 1, gone: 2 });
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

describe("reconcileNow", () => {
  it("reconcile now reports what it fixed", async () => {
    const message = await actions.reconcileNow(undefined);
    expect(reconcileTickets.mock.calls[0][1]).toEqual({
      owner: "acme",
      repo: "it",
    });
    expect(refresh).toHaveBeenCalled();
    expect(message).toBe("Fixed 1 missed and 2 gone.");
  });

  it("says how to set a repository", async () => {
    github.githubEnabled.mockReturnValue(false);
    expect(await actions.reconcileNow(undefined)).toContain("GITHUB_REPO");
    expect(reconcileTickets).not.toHaveBeenCalled();
  });

  it("reports a failed reconciliation", async () => {
    reconcileTickets.mockRejectedValue(new Error("unauthorized"));
    expect(await actions.reconcileNow(undefined)).toBe(
      "The reconciliation failed: unauthorized",
    );
  });

  it("shares the hourly limit with the pull", async () => {
    for (let n = 0; n < 12; n += 1) await actions.syncNow(undefined);
    expect(await actions.reconcileNow(undefined)).toMatch(/^Too many pulls/);
    expect(reconcileTickets).not.toHaveBeenCalled();
  });
});
