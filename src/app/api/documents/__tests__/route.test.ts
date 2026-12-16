import { MockLanguageModelV4 } from "ai/test";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { listDocuments } from "@/lib/documents";
import { clearRequests, listRequests } from "@/lib/requests";
import { DAMAGED_DELIVERY, scripted } from "@/test/documents";
import { mockAgentModel } from "@/test/mock-model";

import { POST } from "../route";
import { DocumentResponse, ErrorResponse, FailureResponse } from "../types";

// The route builds the small model with the Anthropic adapter; here the
// adapter returns a scripted model, so no request leaves the test.
const model = vi.hoisted(() => ({ current: undefined as unknown }));
vi.mock("@ai-sdk/anthropic", () => ({
  createAnthropic: () => () => model.current,
}));
const tracked = vi.hoisted(() => [] as { event: string; props: unknown }[]);
vi.mock("@/lib/analytics", () => ({
  track: async (event: string, props: unknown) => {
    tracked.push({ event, props });
  },
}));

const headers = () => ({ "x-forwarded-for": crypto.randomUUID() });

function post(body: unknown) {
  return new NextRequest("http://localhost/api/documents", {
    method: "POST",
    headers: { ...headers(), "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

function upload(file: File) {
  const form = new FormData();
  form.set("document", file);
  return new NextRequest("http://localhost/api/documents", {
    method: "POST",
    headers: headers(),
    body: form,
  });
}

describe("POST /api/documents", () => {
  beforeEach(async () => {
    await clearRequests();
    tracked.length = 0;
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("files a pasted email as a support request: 201 with the record", async () => {
    model.current = mockAgentModel(...scripted("email", DAMAGED_DELIVERY));
    const res = await POST(
      post({ text: "From: Marta … Order 88213 arrived damaged" }),
    );
    expect(res.status).toBe(201);
    const body = DocumentResponse.parse(await res.json());
    expect(body.request).toMatchObject({
      title: "Order 88213 arrived damaged",
      team: "support",
      priority: "high",
    });
    expect(body.document).toMatchObject({ kind: "email", name: "Pasted text" });
    expect(await listDocuments(body.request.id)).toHaveLength(1);
    expect(tracked).toEqual([
      {
        event: "request_submitted",
        props: {
          requestId: body.request.id,
          team: "support",
          channel: "document",
        },
      },
    ]);
  });

  it("reads a PDF sent as form data", async () => {
    model.current = mockAgentModel(...scripted("email", DAMAGED_DELIVERY));
    const pdf = new File(
      [new TextEncoder().encode("%PDF-1.7 …")],
      "email.pdf",
      {
        type: "application/pdf",
      },
    );
    const res = await POST(upload(pdf));
    expect(res.status).toBe(201);
    expect(DocumentResponse.parse(await res.json()).document.name).toBe(
      "email.pdf",
    );
  });

  it.each([
    ["no text or url", {}],
    ["an empty text", { text: "  " }],
    ["both", { text: "a", url: "https://example.com" }],
    ["a URL that isn't http(s)", { url: "file:///etc/passwd" }],
    ["broken JSON", "{"],
  ])("answers 400 for %s, and calls no model", async (_, body) => {
    model.current = mockAgentModel();
    const res = await POST(post(body));
    expect(res.status).toBe(400);
    ErrorResponse.parse(await res.json());
    expect(await listRequests()).toEqual([]);
  });

  it("answers 400 for a file that isn't a PDF or an image", async () => {
    const res = await POST(
      upload(new File(["hi"], "a.docx", { type: "application/msword" })),
    );
    expect(res.status).toBe(400);
    expect(ErrorResponse.parse(await res.json()).issues[0]).toMatchObject({
      path: ["document"],
      message: "Send a PDF, PNG, JPEG or WebP file.",
    });
  });

  it("answers 400 for a page on a private address, before any model call", async () => {
    model.current = mockAgentModel();
    const res = await POST(post({ url: "http://localhost.localdomain/admin" }));
    expect(res.status).toBe(400);
    expect(ErrorResponse.parse(await res.json()).issues[0].path).toEqual([
      "url",
    ]);
  });

  it("answers 504 and files nothing when the deadline passes", async () => {
    model.current = new MockLanguageModelV4({
      doGenerate: async () => {
        throw new DOMException("The operation timed out.", "TimeoutError");
      },
    });
    const res = await POST(post({ text: "an email" }));
    expect(res.status).toBe(504);
    FailureResponse.parse(await res.json());
    expect(await listRequests()).toEqual([]);
  });

  it("answers 502 and files nothing when the record never fits", async () => {
    const miss = { say: JSON.stringify({ data: { from: 3 }, confidence: [] }) };
    model.current = mockAgentModel(
      { say: JSON.stringify({ kind: "email" }) },
      miss,
      miss,
      miss,
    );
    const res = await POST(post({ text: "an email" }));
    expect(res.status).toBe(502);
    FailureResponse.parse(await res.json());
    expect(await listRequests()).toEqual([]);
  });
});
