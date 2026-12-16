import { beforeEach, describe, expect, it, vi } from "vitest";

import { clearRequests, listRequests } from "@/lib/requests";
import { ACME_INVOICE, scripted } from "@/test/documents";
import { mockAgentModel } from "@/test/mock-model";

import { fileRequest, submitDocument } from "../actions";

// submitDocument builds the small model with the Anthropic adapter; here the
// adapter returns a scripted model, so no request leaves the test.
const model = vi.hoisted(() => ({ current: undefined as unknown }));
vi.mock("@ai-sdk/anthropic", () => ({
  createAnthropic: () => () => model.current,
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
}));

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

describe("submitDocument", () => {
  beforeEach(async () => {
    await clearRequests();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  const upload = (file: File) => {
    const data = new FormData();
    data.set("document", file);
    return data;
  };
  const pdf = () =>
    new File([new TextEncoder().encode("%PDF-1.7")], "invoice-1.pdf", {
      type: "application/pdf",
    });

  it("files the document, then redirects to its request", async () => {
    model.current = mockAgentModel(...scripted("invoice", ACME_INVOICE));
    const filed = submitDocument(undefined, upload(pdf()));
    await expect(filed).rejects.toMatchObject({
      digest: expect.stringMatching(
        /^NEXT_REDIRECT;replace;\/requests\/[0-9a-f-]{36};/,
      ),
    });
    const [request] = await listRequests();
    expect(request).toMatchObject({
      title: "Pay Acme Supplies Co. invoice INV-4471, USD 1,551.35",
      team: "finance",
    });
  });

  it("returns why, and files nothing, for a wrong file or a record that never fits", async () => {
    expect(
      await submitDocument(
        undefined,
        upload(new File(["x"], "a.txt", { type: "text/plain" })),
      ),
    ).toBe("Send a PDF, PNG, JPEG or WebP file.");
    const miss = {
      say: JSON.stringify({ data: { total: "lots" }, confidence: [] }),
    };
    model.current = mockAgentModel(
      { say: JSON.stringify({ kind: "invoice" }) },
      miss,
      miss,
      miss,
    );
    expect(await submitDocument(undefined, upload(pdf()))).toBe(
      "WorkBot couldn't read that document. Try a clearer copy.",
    );
    expect(await listRequests()).toEqual([]);
  });
});
