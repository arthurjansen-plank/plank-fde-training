import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ cookie: undefined as string | undefined }));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "visitor" && state.cookie !== undefined
        ? { name, value: state.cookie }
        : undefined,
  }),
}));

import { VISITOR_COOKIE, visitorId } from "@/lib/visitor";

const ID = "3f2c1a9e-7b4d-4e8a-9c1f-0a2b3c4d5e6f";

beforeEach(() => {
  state.cookie = undefined;
});

describe("visitorId", () => {
  it("returns the id the proxy put in the visitor cookie", async () => {
    state.cookie = ID;
    expect(await visitorId()).toBe(ID);
  });

  it("returns undefined when the request has no cookie", async () => {
    expect(await visitorId()).toBeUndefined();
  });

  it("does not trust a value the proxy could not have written", async () => {
    for (const value of ["", "anonymous", "x".repeat(500), `${ID}; admin`]) {
      state.cookie = value;
      expect(await visitorId()).toBeUndefined();
    }
  });

  it("reads the same cookie name the proxy sets", async () => {
    const { VISITOR_COOKIE: proxyCookie } = await import("@/proxy");
    expect(VISITOR_COOKIE).toBe(proxyCookie);
  });
});

describe("visitorId(request)", () => {
  it("reads a route handler's own request instead of the request scope", async () => {
    const { NextRequest } = await import("next/server");
    const request = new NextRequest("http://localhost/api/chat", {
      headers: { cookie: `visitor=${ID}` },
    });
    expect(await visitorId(request)).toBe(ID);
    expect(await visitorId(new NextRequest("http://localhost/api/chat"))).toBe(
      undefined,
    );
  });
});
