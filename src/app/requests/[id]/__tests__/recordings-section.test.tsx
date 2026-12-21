import { useActionState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Recording } from "@/lib/recordings";

import { RecordingQuestion } from "../recording-question";
import { RecordingsSection } from "../recordings-section";

// The Server Actions run only inside Next.js; the section only binds them.
vi.mock("../actions", () => ({
  attachRecording: async () => undefined,
  askAboutRecording: async () => undefined,
}));

// An answer comes from the last question, which a static render can't ask,
// so the test sets what useActionState returns.
vi.mock("react", async (importOriginal) => {
  const react = await importOriginal<typeof import("react")>();
  return { ...react, useActionState: vi.fn(react.useActionState) };
});

const RECORDING: Recording = {
  id: "8a0f4a39-6b5c-4c2d-9e1f-2a3b4c5d6e7f",
  requestId: "1b2c3d4e-5f60-4a7b-8c9d-0e1f2a3b4c5d",
  name: "refund-freeze.mp4",
  seconds: 42.4,
  scenes: Array.from({ length: 21 }, (_, i) => ({ at: i * 2, text: "…" })),
  summary: [
    { from: 0, to: 24, text: "The agent types US$240 in the amount field." },
    { from: 24, to: 42.4, text: 'A banner reads "Amount over your limit".' },
  ],
  createdAt: new Date("2026-12-16T10:12:00Z"),
};

const render = (recordings: Recording[]) =>
  renderToStaticMarkup(
    <RecordingsSection
      requestId={RECORDING.requestId}
      recordings={recordings}
    />,
  );

describe("RecordingsSection", () => {
  afterEach(() => vi.mocked(useActionState).mockRestore());

  it("offers the upload, a hidden video input, and says what a recording becomes", () => {
    const html = render([]);
    expect(html).toContain("No recordings yet");
    expect(html).toContain(">Attach a recording</button>");
    expect(html).toMatch(/type="file"[^>]*accept="video\/\*"[^>]*hidden/);
    expect(html).toContain("up to 50 MB");
    expect(html).not.toContain('aria-label="Timeline"');
  });

  it("shows each recording's length in m:ss, its frames, the timeline and a question box", () => {
    const html = render([RECORDING]);
    expect(html).toContain('<b class="text-foreground">1</b> recording');
    expect(html).toContain("refund-freeze.mp4");
    expect(html).toMatch(/data-recording="length">0:42</);
    expect(html).toMatch(/>21<\/b> frames/);
    expect(html).toContain("0:00–0:24");
    expect(html).toContain("0:24–0:42");
    expect(html).toContain("Amount over your limit");
    expect(html).toContain('aria-label="Ask about the recording"');
  });

  it("says when a recording has no timeline", () => {
    const html = render([{ ...RECORDING, summary: [] }]);
    expect(html).toContain("No timeline: nothing was described.");
    expect(html).not.toContain('aria-label="Timeline"');
  });
});

describe("RecordingQuestion", () => {
  afterEach(() => vi.mocked(useActionState).mockRestore());
  const action = async () => undefined;

  it("shows the answer under the question it answers", () => {
    vi.mocked(useActionState).mockReturnValueOnce([
      {
        question: "What did the error say?",
        answer: 'At 0:36, a banner read "Amount over your limit".',
      },
      vi.fn(),
      false,
    ]);
    const html = renderToStaticMarkup(<RecordingQuestion action={action} />);
    expect(html).toContain("What did the error say?");
    expect(html).toMatch(/data-answer="true">At 0:36, a banner read/);
  });

  it("shows why there is no answer when the cap refuses", () => {
    vi.mocked(useActionState).mockReturnValueOnce([
      {
        question: "What happened?",
        error: "A request can take 20 questions an hour. Try again in 7 min.",
      },
      vi.fn(),
      false,
    ]);
    expect(renderToStaticMarkup(<RecordingQuestion action={action} />)).toMatch(
      /role="alert"[^>]*>A request can take 20 questions an hour/,
    );
  });
});
