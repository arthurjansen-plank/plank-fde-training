import { describe, expect, it } from "vitest";

import {
  documentReceived,
  documentReviewed,
  remindersRequested,
} from "@/inngest/events";

// Each event checks its data at the boundary: a malformed event is refused
// when it is created and validated, before any run starts on it.
const ID = "5d1f0e9c-2b3a-4c4d-8e5f-6a7b8c9d0e1f";

describe("the workflow events", () => {
  it("are named as the engine sees them", () => {
    expect([
      documentReceived.name,
      documentReviewed.name,
      remindersRequested.name,
    ]).toEqual([
      "document/received",
      "document/reviewed",
      "reminders/requested",
    ]);
  });

  it("take a document's id, and refuse anything else", async () => {
    await expect(
      documentReceived.create({ id: ID }).validate(),
    ).resolves.toBeUndefined();
    await expect(
      documentReceived.create({ id: "42" }).validate(),
    ).rejects.toThrow();
  });

  it("take an approval with its corrections, or a rejection", async () => {
    await expect(
      documentReviewed
        .create({ id: ID, decision: "approve", corrected: { tax: 151.35 } })
        .validate(),
    ).resolves.toBeUndefined();
    await expect(
      documentReviewed.create({ id: ID, decision: "reject" }).validate(),
    ).resolves.toBeUndefined();
  });

  it("refuse a decision that isn't one, or an approval without its corrections", async () => {
    await expect(
      // @ts-expect-error: "maybe" is not a decision.
      documentReviewed.create({ id: ID, decision: "maybe" }).validate(),
    ).rejects.toThrow();
    await expect(
      // @ts-expect-error: an approval says what it corrected ({} for nothing).
      documentReviewed.create({ id: ID, decision: "approve" }).validate(),
    ).rejects.toThrow();
  });
});
