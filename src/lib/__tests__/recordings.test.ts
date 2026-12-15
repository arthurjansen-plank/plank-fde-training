import { describe, expect, it } from "vitest";

import {
  getRecording,
  listRecordings,
  type NewRecording,
  saveRecording,
} from "@/lib/recordings";
import { clearRequests, createRequest } from "@/lib/requests";

// The table runs on the in-memory Postgres (PGlite) of vitest.config.mts.

const READ: NewRecording = {
  name: "refund-freeze.mp4",
  seconds: 42.3,
  scenes: [
    { at: 0, text: "The billing tool opens on order 88213." },
    { at: 2, text: 'An error banner reads "Amount over your limit".' },
  ],
  summary: [
    { from: 0, to: 2, text: "The billing tool opens on order 88213." },
    {
      from: 2,
      to: 42.3,
      text: 'An error banner reads "Amount over your limit".',
    },
  ],
};

const newRequest = () =>
  createRequest({ title: "Billing tool freezes on refund", team: "support" });

describe("recordings", () => {
  it("saves a recording and reads it back, with its notes and timeline parsed", async () => {
    const request = await newRequest();
    const saved = await saveRecording(request.id, READ);
    expect(saved).toMatchObject({ requestId: request.id, ...READ });
    expect(saved.createdAt).toBeInstanceOf(Date);
    expect(await getRecording(saved.id)).toEqual(saved);
  });

  it("lists a request's recordings newest first, apart from other requests'", async () => {
    const a = await newRequest();
    const b = await newRequest();
    const first = await saveRecording(a.id, { ...READ, name: "first.mp4" });
    const second = await saveRecording(a.id, { ...READ, name: "second.mp4" });
    await saveRecording(b.id, { ...READ, name: "other.mp4" });
    expect((await listRecordings(a.id)).map((r) => r.id)).toEqual([
      second.id,
      first.id,
    ]);
    expect(await listRecordings("not-an-id")).toEqual([]);
    expect(await getRecording("not-an-id")).toBeUndefined();
  });

  it("refuses a recording on a missing request, and goes with its request", async () => {
    await expect(
      saveRecording("00000000-0000-4000-8000-000000000000", READ),
    ).rejects.toThrow();
    const request = await newRequest();
    const saved = await saveRecording(request.id, READ);
    await clearRequests();
    expect(await getRecording(saved.id)).toBeUndefined();
  });
});
