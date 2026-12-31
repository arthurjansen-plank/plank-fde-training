import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { config, proxy, VISITOR_COOKIE } from "../proxy";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe("proxy: the visitor cookie", () => {
  it("gives a new visitor a random uuid, for a year, that page scripts can't read", () => {
    const response = proxy(
      new NextRequest("https://workbot.example.com/requests"),
    );
    const cookie = response.cookies.get(VISITOR_COOKIE);
    expect(cookie?.value).toMatch(UUID);
    expect(cookie).toMatchObject({
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      httpOnly: true,
      sameSite: "lax",
      secure: true,
    });
  });

  it("is not marked secure on plain http, or localhost could never send it back", () => {
    const response = proxy(new NextRequest("http://localhost:3000/"));
    expect(response.cookies.get(VISITOR_COOKIE)?.secure).toBe(false);
  });

  it("hands the new id to this same request, so its first page view counts", () => {
    const response = proxy(
      new NextRequest("http://localhost:3000/policies/travel"),
    );
    const id = response.cookies.get(VISITOR_COOKIE)?.value;
    // Next.js passes request cookies set in proxy on through this header.
    expect(response.headers.get("x-middleware-request-cookie")).toContain(
      `${VISITOR_COOKIE}=${id}`,
    );
  });

  it("leaves a returning visitor's id alone", () => {
    const request = new NextRequest("http://localhost:3000/requests");
    request.cookies.set(VISITOR_COOKIE, "11111111-1111-4111-8111-111111111111");
    expect(proxy(request).headers.get("set-cookie")).toBeNull();
  });

  it("gives every new visitor a different id", () => {
    const ids = new Set(
      Array.from(
        { length: 200 },
        () =>
          proxy(new NextRequest("http://localhost:3000/")).cookies.get(
            VISITOR_COOKIE,
          )?.value,
      ),
    );
    expect(ids.size).toBe(200);
  });
});

describe("proxy: who has to sign in", () => {
  const visit = (path: string, headers: Record<string, string> = {}) =>
    proxy(new NextRequest(`http://localhost:3000${path}`, { headers }));
  const location = (path: string, headers?: Record<string, string>) =>
    visit(path, headers).headers.get("location");

  it("sends /admin/tickets without a session to sign in", () => {
    expect(location("/admin/tickets")).toBe(
      "http://localhost:3000/sign-in?next=%2Fadmin%2Ftickets",
    );
  });

  it("lets /policies through", () => {
    expect(location("/policies")).toBeNull();
  });

  it("guards each employee area and everything under it, keeping the query", () => {
    for (const path of [
      "/admin",
      "/requests",
      "/requests/abc/edit",
      "/dashboards",
      "/voice",
    ]) {
      expect(location(path), path).toContain("/sign-in?next=");
    }
    expect(location("/requests?team=finance&status=new")).toBe(
      "http://localhost:3000/sign-in?next=%2Frequests%3Fteam%3Dfinance%26status%3Dnew",
    );
  });

  it("lets every other page through, a lookalike path included", () => {
    for (const path of ["/", "/chat", "/sign-in", "/settings", "/voicemail"]) {
      expect(location(path), path).toBeNull();
    }
  });

  it("lets a session cookie or a bearer through, to be checked later", () => {
    expect(location("/admin", { cookie: "workbot_session=x" })).toBeNull();
    expect(location("/admin", { authorization: "Bearer wb_x" })).toBeNull();
    expect(location("/admin", { authorization: "Basic abc" })).not.toBeNull();
  });

  it("gives a redirected new visitor the visitor cookie too", () => {
    expect(visit("/admin").cookies.get(VISITOR_COOKIE)?.value).toMatch(UUID);
  });
});

describe("proxy: which requests it runs on", () => {
  const runsOn = (url: string) => unstable_doesMiddlewareMatch({ config, url });

  it("runs on every page", () => {
    for (const url of [
      "/",
      "/requests",
      "/requests/new",
      "/requests/abc",
      "/policies/travel",
      "/admin/settings",
      "/health",
    ]) {
      expect(runsOn(url), url).toBe(true);
    }
  });

  it("skips /api, Next.js's own files and the icons", () => {
    for (const url of [
      "/api/health",
      "/api/requests",
      "/_next/static/chunks/app.js",
      "/_next/image?url=x",
      "/favicon.ico",
      "/icon.svg",
      "/robots.txt",
    ]) {
      expect(runsOn(url), url).toBe(false);
    }
  });
});
