import { existsSync } from "node:fs";

import { refresh } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { investigate, type Investigation } from "@/lib/investigate";
import { customerSections } from "@/lib/knowledge-tools";
import { listRecordings, saveRecording } from "@/lib/recordings";
import { latestReport } from "@/lib/reports";
import { clearRequests, createRequest, getRequest } from "@/lib/requests";
import {
  askRecording,
  describeFrames,
  duration,
  extractFrames,
  summarize,
} from "@/lib/video";

import {
  askAboutRecording,
  attachRecording,
  changeStatus,
  investigateRequest,
} from "../actions";

// refresh() only works inside a real Server Action, so the tests replace it.
vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/cache")>()),
  refresh: vi.fn(),
}));

// The analyst is tested on its own (investigate.test.ts); here it answers
// at once, so the test checks only what the action does with the result.
vi.mock("@/lib/investigate", () => ({ investigate: vi.fn() }));

// The video pipeline is tested on its own (video.test.ts, with the real
// ffmpeg); here each step answers at once.
vi.mock("@/lib/video", () => ({
  extractFrames: vi.fn(),
  duration: vi.fn(),
  describeFrames: vi.fn(),
  summarize: vi.fn(),
  askRecording: vi.fn(),
}));

const RESULT = {
  report: "No: a team lead approves it [policies/refunds#who-can-refund-what].",
  findings: [
    {
      text: "Support agents can refund up to US$200 per order without approval.",
      source: "policies/refunds#who-can-refund-what",
    },
  ],
  usage: { inputTokens: 100, outputTokens: 50, dollars: 0.0052 },
  run: { stopped: "answered" },
} as unknown as Investigation;

describe("changeStatus", () => {
  beforeEach(async () => {
    await clearRequests();
    vi.mocked(refresh).mockClear();
  });

  it("moves the request to the new status, then refreshes the page", async () => {
    const request = await createRequest({
      title: "Order laptops",
      team: "finance",
    });
    await changeStatus(request.id, "in_progress");
    expect((await getRequest(request.id))?.status).toBe("in_progress");
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("ignores an unknown status", async () => {
    const request = await createRequest({
      title: "Order laptops",
      team: "finance",
    });
    await changeStatus(request.id, "archived");
    expect((await getRequest(request.id))?.status).toBe("open");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("ignores an id that is not a request", async () => {
    await changeStatus("00000000-0000-4000-8000-000000000000", "done");
    await changeStatus("not-an-id", "done");
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe("investigateRequest", () => {
  beforeEach(async () => {
    await clearRequests();
    vi.mocked(refresh).mockClear();
    vi.mocked(investigate).mockReset().mockResolvedValue(RESULT);
  });

  it("asks the research agent the request's title and details, files the report and refreshes the page", async () => {
    const request = await createRequest({
      title: "Can support refund $250?",
      details: "Order 88213, a printer returned opened.",
      team: "support",
    });
    expect(await investigateRequest(request.id)).toBeUndefined();

    expect(investigate).toHaveBeenCalledOnce();
    const [question, model, options] = vi.mocked(investigate).mock.calls[0];
    expect(question).toBe(
      "Can support refund $250?\n\nOrder 88213, a printer returned opened.",
    );
    // One agent, on the research route's model, reading only what customers
    // may: the page has no sign-in.
    expect(model).toBeDefined();
    expect(options?.sections).toEqual(customerSections);

    const report = await latestReport(request.id);
    expect(report).toMatchObject({
      report: RESULT.report,
      findings: RESULT.findings,
      dollars: 0.0052,
    });
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("files a new report each time, so the page shows the latest", async () => {
    const request = await createRequest({
      title: "Can support refund $250?",
      team: "support",
    });
    await investigateRequest(request.id);
    vi.mocked(investigate).mockResolvedValue({
      ...RESULT,
      report: "Second run.",
    });
    await investigateRequest(request.id);
    expect(vi.mocked(investigate).mock.calls[1][0]).toBe(
      "Can support refund $250?",
    );
    expect((await latestReport(request.id))?.report).toBe("Second run.");
  });

  it("runs at most 3 times an hour on one request, and says so", async () => {
    const request = await createRequest({
      title: "Can support refund $250?",
      team: "support",
    });
    for (let i = 0; i < 3; i += 1) await investigateRequest(request.id);
    vi.mocked(refresh).mockClear();
    expect(await investigateRequest(request.id)).toMatch(
      /^A request can be investigated 3 times an hour\. Try again in \d+ min\.$/,
    );
    expect(investigate).toHaveBeenCalledTimes(3);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("says the run failed, and files nothing, when the analyst throws", async () => {
    const request = await createRequest({
      title: "Can support refund $250?",
      team: "support",
    });
    vi.mocked(investigate).mockRejectedValue(new Error("Overloaded"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await investigateRequest(request.id)).toMatch(
      /investigation failed, and no report was filed/,
    );
    expect(await latestReport(request.id)).toBeUndefined();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("ignores an id that is not a request", async () => {
    for (const id of ["00000000-0000-4000-8000-000000000000", "not-an-id"]) {
      expect(await investigateRequest(id)).toBe(
        "This request no longer exists.",
      );
    }
    expect(investigate).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });
});

const SCENES = [
  { at: 0, text: "The billing tool opens on order 88213." },
  { at: 2, text: 'An error banner reads "Amount over your limit".' },
];
const SPANS = [
  { from: 0, to: 2, text: "The billing tool opens on order 88213." },
  { from: 2, to: 4.2, text: 'An error banner reads "Amount over your limit".' },
];

const upload = (file: File) => {
  const form = new FormData();
  form.set("file", file);
  return form;
};
const VIDEO = () =>
  new File([new Uint8Array(1024)], "refund-freeze.mp4", { type: "video/mp4" });

const newRequest = () =>
  createRequest({ title: "Billing tool freezes on refund", team: "support" });

describe("attachRecording", () => {
  beforeEach(async () => {
    await clearRequests();
    vi.mocked(refresh).mockClear();
    vi.mocked(extractFrames)
      .mockReset()
      .mockResolvedValue(
        SCENES.map((s) => ({ at: s.at, png: Buffer.from("png") })),
      );
    vi.mocked(duration).mockReset().mockResolvedValue(4.2);
    vi.mocked(describeFrames).mockReset().mockResolvedValue(SCENES);
    vi.mocked(summarize).mockReset().mockResolvedValue(SPANS);
  });

  it("reads the video in a temporary folder, saves its timeline, refreshes, and removes the folder", async () => {
    const request = await newRequest();
    expect(
      await attachRecording(request.id, undefined, upload(VIDEO())),
    ).toBeUndefined();

    const [file] = vi.mocked(extractFrames).mock.calls[0];
    expect(file).toMatch(/workbot-recording-/);
    expect(existsSync(file)).toBe(false);
    expect(vi.mocked(summarize).mock.calls[0][2]).toEqual({ seconds: 4.2 });
    const [saved] = await listRecordings(request.id);
    expect(saved).toMatchObject({
      name: "refund-freeze.mp4",
      seconds: 4.2,
      scenes: SCENES,
      summary: SPANS,
    });
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("refuses what isn't a video, saving nothing", async () => {
    const request = await newRequest();
    expect(await attachRecording(request.id, undefined, new FormData())).toBe(
      "Choose a video file.",
    );
    const notes = new File(["hello"], "notes.txt", { type: "text/plain" });
    expect(await attachRecording(request.id, undefined, upload(notes))).toMatch(
      /^notes\.txt isn't a video/,
    );
    expect(await attachRecording("not-an-id", undefined, upload(VIDEO()))).toBe(
      "This request no longer exists.",
    );
    expect(extractFrames).not.toHaveBeenCalled();
  });

  it("reads at most 3 recordings an hour on one request, and says so", async () => {
    const request = await newRequest();
    for (let i = 0; i < 3; i += 1) {
      await attachRecording(request.id, undefined, upload(VIDEO()));
    }
    expect(
      await attachRecording(request.id, undefined, upload(VIDEO())),
    ).toMatch(
      /^A request can take 3 recordings an hour\. Try again in \d+ min\.$/,
    );
    expect(extractFrames).toHaveBeenCalledTimes(3);
    expect(await listRecordings(request.id)).toHaveLength(3);
  });

  it("says so, saves nothing and still removes the folder when reading fails", async () => {
    const request = await newRequest();
    vi.mocked(describeFrames).mockRejectedValue(new Error("Overloaded"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(
      await attachRecording(request.id, undefined, upload(VIDEO())),
    ).toMatch(/couldn't be read/);
    expect(existsSync(vi.mocked(extractFrames).mock.calls[0][0])).toBe(false);
    expect(await listRecordings(request.id)).toEqual([]);
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe("askAboutRecording", () => {
  const ask = (question: string) => {
    const form = new FormData();
    form.set("question", question);
    return form;
  };

  beforeEach(async () => {
    await clearRequests();
    vi.mocked(askRecording)
      .mockReset()
      .mockResolvedValue('At 0:02, a banner read "Amount over your limit".');
  });

  it("answers from the saved frame notes, with the question it answers", async () => {
    const request = await newRequest();
    const recording = await saveRecording(request.id, {
      name: "refund-freeze.mp4",
      seconds: 4.2,
      scenes: SCENES,
      summary: SPANS,
    });
    expect(
      await askAboutRecording(
        recording.id,
        undefined,
        ask("  What did the error say? "),
      ),
    ).toEqual({
      question: "What did the error say?",
      answer: 'At 0:02, a banner read "Amount over your limit".',
    });
    const [scenes, question] = vi.mocked(askRecording).mock.calls[0];
    expect(scenes).toEqual(SCENES);
    expect(question).toBe("What did the error say?");
  });

  it("takes at most 20 questions an hour on one request, and says so", async () => {
    const request = await newRequest();
    const recording = await saveRecording(request.id, {
      name: "a.mp4",
      seconds: 4,
      scenes: SCENES,
      summary: SPANS,
    });
    for (let i = 0; i < 20; i += 1) {
      await askAboutRecording(recording.id, undefined, ask("What happened?"));
    }
    const refused = await askAboutRecording(
      recording.id,
      undefined,
      ask("What happened?"),
    );
    expect(refused).toMatchObject({
      question: "What happened?",
      error: expect.stringMatching(
        /^A request can take 20 questions an hour\. Try again in \d+ min\.$/,
      ),
    });
    expect(askRecording).toHaveBeenCalledTimes(20);
  });

  it("asks nothing for a blank question, or a recording that isn't there", async () => {
    expect(
      await askAboutRecording(crypto.randomUUID(), undefined, ask("   ")),
    ).toBeUndefined();
    expect(
      await askAboutRecording("not-an-id", undefined, ask("What happened?")),
    ).toEqual({
      question: "What happened?",
      error: "This recording no longer exists.",
    });
    expect(askRecording).not.toHaveBeenCalled();
  });
});
