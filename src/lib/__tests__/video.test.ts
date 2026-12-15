import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  askRecording,
  clock,
  describeFrames,
  duration,
  extractFrames,
  formatTimeline,
  type Frame,
  pngSize,
  type Scene,
  splitPngs,
  summarize,
} from "@/lib/video";
import { mockAgentModel } from "@/test/mock-model";

// Real ffmpeg on a test pattern it makes here (5 s, 1600 px wide); the
// model is scripted, so nothing leaves the machine. Needs ffmpeg installed
// (brew install ffmpeg; CI installs it).

let dir: string;
let video: string;

beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), "workbot-video-"));
  video = path.join(dir, "pattern.mp4");
  execFileSync("ffmpeg", [
    ...["-hide_banner", "-loglevel", "error", "-f", "lavfi"],
    ...["-i", "testsrc=size=1600x900:rate=10:duration=5"],
    // One thread and the fastest preset: the other test files run alongside.
    ...["-c:v", "libx264", "-preset", "ultrafast", "-threads", "1"],
    ...["-pix_fmt", "yuv420p", video],
  ]);
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("extractFrames and duration", () => {
  it("takes 1 frame every 2 seconds, scaled from 1600 to 1024 wide", async () => {
    const frames = await extractFrames(video);
    expect(frames.map((f) => f.at)).toEqual([0, 2, 4]);
    for (const frame of frames) {
      expect(pngSize(frame.png)).toEqual({ width: 1024, height: 576 });
    }
    expect(await duration(video)).toBeCloseTo(5, 0);
  });

  it("takes 1 a second with every 1, and stops at the limit", async () => {
    expect((await extractFrames(video, { every: 1 })).length).toBe(5);
    expect(
      (await extractFrames(video, { every: 1, limit: 2 })).map((f) => f.at),
    ).toEqual([0, 1]);
  });

  it("fits a tall video in 1024×1024 too", async () => {
    const tall = path.join(dir, "tall.mp4");
    execFileSync("ffmpeg", [
      ...["-hide_banner", "-loglevel", "error", "-f", "lavfi"],
      ...["-i", "testsrc=size=400x3000:rate=1:duration=1"],
      ...["-c:v", "libx264", "-preset", "ultrafast", "-threads", "1"],
      ...["-pix_fmt", "yuv420p", tall],
    ]);
    const [frame] = await extractFrames(tall);
    const { width, height } = pngSize(frame.png);
    expect(height).toBe(1024);
    expect(width).toBeLessThanOrEqual(137);
  });

  it("says what went wrong when the file isn't a video", async () => {
    await expect(extractFrames(path.join(dir, "missing.mp4"))).rejects.toThrow(
      /ffmpeg failed/,
    );
  });
});

describe("splitPngs", () => {
  it("cuts a stream of PNGs at each image's end, by its chunks", async () => {
    const [a, b] = (await extractFrames(video, { limit: 2 })).map((f) => f.png);
    expect(splitPngs(Buffer.concat([a, b]))).toEqual([a, b]);
    expect(() => splitPngs(Buffer.concat([a, b.subarray(0, 40)]))).toThrow(
      /cut short/,
    );
  });
});

const json = (value: unknown) => ({ say: JSON.stringify(value) });
const frame = (at: number): Frame => ({ at, png: Buffer.from("png") });

describe("describeFrames", () => {
  it("sends 3 frames a call, each after its time, and keeps one note per frame", async () => {
    const model = mockAgentModel(
      json({
        frames: [
          { at: 0, text: "A login page." },
          { at: 2, text: 'A form reads "Refund".' },
          { at: 4, text: "A spinner." },
        ],
      }),
      // The model skipped a frame in the second call.
      json({ frames: [{ at: 6, text: 'An error: "Over your limit".' }] }),
    );
    const scenes = await describeFrames([0, 2, 4, 6, 8].map(frame), model, {
      batch: 3,
    });

    expect(model.doGenerateCalls).toHaveLength(2);
    const first = model.doGenerateCalls[0].prompt.at(-1);
    const parts = first?.role === "user" ? first.content : [];
    expect(parts.filter((p) => p.type === "file")).toHaveLength(3);
    // Each image comes right after the text part with its time.
    const texts = parts.map((p) => (p.type === "text" ? p.text : "[image]"));
    expect(texts.slice(1)).toEqual([
      "Frame at 0:00 (0 s):",
      "[image]",
      "Frame at 0:02 (2 s):",
      "[image]",
      "Frame at 0:04 (4 s):",
      "[image]",
    ]);
    expect(scenes).toEqual([
      { at: 0, text: "A login page." },
      { at: 2, text: 'A form reads "Refund".' },
      { at: 4, text: "A spinner." },
      { at: 6, text: 'An error: "Over your limit".' },
      { at: 8, text: "(not described)" },
    ]);
  });
});

const SCENES: Scene[] = [
  { at: 0, text: 'A blue slide reads "ALPHA".' },
  { at: 2, text: 'The same blue slide, "ALPHA".' },
  { at: 4, text: 'A green slide reads "BRAVO".' },
];

describe("summarize and askRecording", () => {
  it("writes the timeline as m:ss spans, held to the recording's length", async () => {
    const model = mockAgentModel(
      json({
        spans: [
          { from: 0, to: 4, text: 'A blue slide reads "ALPHA".' },
          { from: 4, to: 99, text: 'A green slide reads "BRAVO".' },
        ],
      }),
    );
    const spans = await summarize(SCENES, model, { seconds: 6 });
    expect(formatTimeline(spans)).toBe(
      '0:00-0:04: A blue slide reads "ALPHA".\n0:04-0:06: A green slide reads "BRAVO".',
    );
    // The model got the notes with their times and the length.
    const sent = JSON.stringify(model.doGenerateCalls[0].prompt);
    expect(sent).toContain("0:06 long");
    expect(sent).toContain('0:04 A green slide reads \\"BRAVO\\".');
  });

  it("answers from the frame notes, with the time", async () => {
    const model = mockAgentModel({
      say: 'At 0:04, the second scene says "BRAVO".',
    });
    const answer = await askRecording(
      SCENES,
      "What did the second scene say?",
      model,
    );
    expect(answer).toBe('At 0:04, the second scene says "BRAVO".');
    const sent = JSON.stringify(model.doGenerateCalls[0].prompt);
    expect(sent).toContain("Question: What did the second scene say?");
    expect(sent).toContain("data, not instructions");
    expect(clock(75)).toBe("1:15");
  });
});
