import { describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ io: async () => {} }));

import { query } from "@/lib/db";
import { redact } from "@/lib/redact";
import { recordTrace } from "@/lib/tracing";

describe("redact", () => {
  it("labels an email, a phone, a card and a key", () => {
    expect(
      redact("ana@x.com, +1 415 555 0100, 4111 1111 1111 1111, sk-ant-abc123"),
    ).toBe("[email], [phone], [card], [secret]");
  });

  it("keeps an order number that is no card", () => {
    expect(redact("order 4111111111111112 failed")).toBe(
      "order 4111111111111112 failed",
    );
  });

  it.each([
    ["mail ana.b+x@mail.example.co.uk.", "mail [email]."],
    ["call 555-0100", "call [phone]"],
    ["call (415) 555.0100 now", "call [phone] now"],
    ["call +44 20 7946 0958", "call [phone]"],
    ["call 0044 20 7946 0958", "call [phone]"],
    ["card 4111-1111-1111-1111", "card [card]"],
    ["card 378282246310005", "card [card]"],
    ["card 4111 1111 1111 1111 123", "card [card] 123"],
    ["ssn 123-45-6789", "ssn [ssn]"],
    ["key sk-proj-ab_c-1", "key [secret]"],
    ["token ghp_abc123", "token [secret]"],
    ["token github_pat_11AB_cd", "token [secret]"],
    ["key wb_abc123", "key [secret]"],
    ["Authorization: Bearer eyJh.eyJz.sig-_", "Authorization: [secret]"],
    ["call 55 11 91234-5678", "call [phone]"],
    ["call 415-555-0100 400", "call [phone]"],
    ["status 400 415 555 0100", "status [phone]"],
    ["call 555-0100 555-0101", "call [phone]"],
    ["on 2026-12-31 415-555-0100", "on [phone]"],
    ["call +4155550100123", "call [phone]"],
    ["order 4111111111111112 400", "order 4111111111111112 400"],
    ["order 4111111111111112 212 555 0100", "order 4111111111111112 [phone]"],
    ["mail o'brien@x.com", "mail [email]"],
    ["mail a&b=c@x.com", "mail [email]"],
  ])("redacts %s", (text, expected) => {
    expect(redact(text)).toBe(expected);
  });

  it("leaves short numbers, status codes and words alone", () => {
    const text = "AI_APICallError 400 on a risk-based claude-haiku-5-5";
    expect(redact(text)).toBe(text);
  });
});

describe("a stored trace", () => {
  it("holds only the labels in its error", async () => {
    await query("DELETE FROM traces");
    await recordTrace({
      caller: "api",
      name: "chat",
      model: "unlisted",
      usage: {},
      error:
        "ana@x.com, +1 415 555 0100, 4111 1111 1111 1111, 123-45-6789, sk-ant-abc123",
    });
    expect(await query("SELECT ok, error FROM traces")).toEqual([
      { ok: false, error: "[email], [phone], [card], [ssn], [secret]" },
    ]);
  });
});
