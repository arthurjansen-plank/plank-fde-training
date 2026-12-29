import { createHmac } from "node:crypto";

import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { query } from "@/lib/db";
import { listTickets } from "@/lib/tickets";

import { POST } from "../route";
import { ErrorResponse, GithubWebhookResponse } from "../types";

// env is read when it is first imported, so stub it before the imports run.
const SECRET = vi.hoisted(() => {
  const secret = "test-webhook-secret-0123456789abcdef";
  vi.stubEnv("GITHUB_WEBHOOK_SECRET", secret);
  vi.stubEnv("GITHUB_REPO", "acme/app");
  return secret;
});

const issue = {
  number: 7,
  title: "Printer jams",
  body: "It jams on every print.",
  state: "open",
  labels: [{ name: "bug" }],
  updated_at: "2026-12-29T10:00:00Z",
  html_url: "https://github.com/acme/app/issues/7",
};

const delivery = (action: string, changes: object = {}) => ({
  action,
  issue: { ...issue, ...changes },
  repository: { full_name: "acme/app" },
});

const sign = (body: string, secret = SECRET) =>
  `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;

function post(
  payload: unknown,
  { event = "issues", signature }: { event?: string; signature?: string } = {},
) {
  const body = typeof payload === "string" ? payload : JSON.stringify(payload);
  return new NextRequest("http://localhost/api/github-webhook", {
    method: "POST",
    headers: {
      "x-github-event": event,
      "x-hub-signature-256": signature ?? sign(body),
    },
    body,
  });
}

const stored = () => listTickets("acme/app");
const events = () => query("SELECT path, kind, ticket_id FROM ticket_events");

beforeEach(async () => {
  await query("DELETE FROM tickets");
  await query("DELETE FROM ticket_events");
});

describe("POST /api/github-webhook", () => {
  it("stores a signed issue and logs its lag", async () => {
    const response = await POST(post(delivery("edited")));

    expect(response.status).toBe(200);
    GithubWebhookResponse.parse(await response.json());
    expect(await stored()).toMatchObject([
      { id: "github:acme/app#7", title: "Printer jams" },
    ]);
    expect(await events()).toEqual([
      { path: "webhook", kind: "lag", ticket_id: "github:acme/app#7" },
    ]);
  });

  it("refuses a wrong signature", async () => {
    const body = JSON.stringify(delivery("edited"));
    for (const signature of [sign(body, "another-secret"), "sha256=ab", ""]) {
      const response = await POST(post(body, { signature }));
      expect(response.status).toBe(401);
      ErrorResponse.parse(await response.json());
    }
    // Refused before parsing: a broken body with no good signature is 401.
    expect((await POST(post("{", { signature: "" }))).status).toBe(401);
    expect(await stored()).toEqual([]);
  });

  it("refuses every delivery when no secret is set", async () => {
    vi.stubEnv("GITHUB_WEBHOOK_SECRET", "");
    vi.resetModules();
    const fresh = await import("../route");
    const body = JSON.stringify(delivery("edited"));

    const response = await fresh.POST(
      post(body, { signature: sign(body, "") }),
    );

    expect(response.status).toBe(401);
    vi.stubEnv("GITHUB_WEBHOOK_SECRET", SECRET);
  });

  it("deletes a deleted issue", async () => {
    await POST(post(delivery("opened")));

    const response = await POST(post(delivery("deleted")));

    expect(response.status).toBe(200);
    GithubWebhookResponse.parse(await response.json());
    expect(await stored()).toEqual([]);
  });

  it("accepts labels as names and as objects", async () => {
    const labels = ["urgent", { name: "bug" }];

    const response = await POST(post(delivery("labeled", { labels })));

    expect(response.status).toBe(200);
    expect((await stored())[0]?.labels).toEqual(["urgent", "bug"]);
  });

  it("ignores another event or repository", async () => {
    const ping = await POST(post({ zen: "Hi." }, { event: "ping" }));
    const other = await POST(
      post({ ...delivery("edited"), repository: { full_name: "acme/other" } }),
    );

    expect([ping.status, other.status]).toEqual([204, 204]);
    expect(await stored()).toEqual([]);
    expect(await events()).toEqual([]);
  });

  it("refuses a malformed body", async () => {
    for (const payload of [
      "{",
      { action: "edited" },
      delivery("edited", { number: "seven" }),
      delivery("edited", { updated_at: "yesterday" }),
    ]) {
      const response = await POST(post(payload));
      expect(response.status).toBe(400);
      ErrorResponse.parse(await response.json());
    }
    expect(await stored()).toEqual([]);
  });
});
