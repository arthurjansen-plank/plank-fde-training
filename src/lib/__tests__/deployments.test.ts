import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getDeployments } from "@/lib/deployments";

const config = vi.hoisted(() => ({
  vercel: null as {
    token: string;
    projectId: string;
    teamId: string | null;
  } | null,
}));
vi.mock("@/lib/config", () => ({ config }));

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  config.vercel = { token: "token", projectId: "project", teamId: null };
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

describe("getDeployments", () => {
  it("says a non-JSON answer is not JSON", async () => {
    fetchMock.mockResolvedValue(new Response("<html>", { status: 200 }));
    expect(await getDeployments()).toEqual({
      status: "error",
      message: "Vercel answered with something other than JSON.",
    });
  });

  it("asks for nothing when Vercel is not configured", async () => {
    config.vercel = null;
    expect(await getDeployments()).toEqual({ status: "not-configured" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reports the status of a failed answer", async () => {
    fetchMock.mockResolvedValue(
      new Response("oops", {
        status: 500,
        statusText: "Internal Server Error",
      }),
    );
    expect(await getDeployments()).toEqual({
      status: "error",
      message: "Vercel API answered 500 Internal Server Error",
    });
  });

  it("still blames the network when the request or the body read fails", async () => {
    const broken = new ReadableStream({
      start: (controller) => controller.error(new TypeError("terminated")),
    });
    fetchMock
      .mockRejectedValueOnce(new TypeError("fetch failed"))
      .mockResolvedValueOnce(new Response(broken));
    for (const reason of ["fetch failed", "terminated"]) {
      expect(await getDeployments()).toEqual({
        status: "error",
        message: `Could not reach Vercel: ${reason}`,
      });
    }
  });

  it("skips entries without a uid, url, known state or numeric created", async () => {
    const good = { uid: "a", url: "a.vercel.app", state: "READY", created: 1 };
    fetchMock.mockResolvedValue(
      Response.json({
        deployments: [
          good,
          { ...good, uid: undefined },
          { ...good, url: "" },
          { ...good, state: "DELETED" },
          { ...good, created: "1" },
          null,
        ],
      }),
    );
    const result = await getDeployments();
    expect(result.status === "ok" && result.deployments).toEqual([
      expect.objectContaining({ id: "a", url: "a.vercel.app" }),
    ]);
  });
});
