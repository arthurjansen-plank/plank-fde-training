import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import {
  askRecording,
  describeFrames,
  duration,
  extractFrames,
  formatTimeline,
  type ModelUse,
  summarize,
} from "@/lib/video";
import { labeledVideo } from "@/test/labeled-video";
import { chatModel } from "@/lib/web-chat";

// The pipeline on the real small model: run with npm run test:live, never
// npm test. Needs Chrome, ffmpeg and the key. Chrome draws 3 labeled scenes
// (ALPHA, BRAVO, CHARLIE, 4 s each) and ffmpeg joins them into 12 s.

const dir = mkdtempSync(path.join(tmpdir(), "workbot-video-live-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("a recording read by the real small model", () => {
  it("reads each scene's label, writes a timeline from 0:00, and says which scene said what", async () => {
    const video = await labeledVideo(dir);
    const model = chatModel("small");
    let dollars = 0;
    const onUse = (u: ModelUse) => {
      dollars += u.dollars ?? 0;
    };

    const frames = await extractFrames(video);
    const seconds = await duration(video);
    expect(frames.map((f) => f.at)).toEqual([0, 2, 4, 6, 8, 10]);

    const scenes = await describeFrames(frames, model, { onUse });
    const spans = await summarize(scenes, model, { seconds, onUse });
    const answer = await askRecording(
      scenes,
      "What did the second scene say?",
      model,
      { onUse },
    );
    console.info(
      `${scenes.map((s) => `${s.at}s ${s.text}`).join("\n")}\n\n${formatTimeline(spans)}\n\nA: ${answer}\n($${dollars.toFixed(4)})`,
    );

    // Each label read from its frames.
    const at = (s: number) => scenes.find((scene) => scene.at === s)?.text;
    expect(at(0)).toMatch(/ALPHA/);
    expect(at(4)).toMatch(/BRAVO/);
    expect(at(8)).toMatch(/CHARLIE/);
    // The timeline starts at 0:00 and names all 3.
    expect(spans[0].from).toBe(0);
    const timeline = formatTimeline(spans);
    expect(timeline).toMatch(/^0:00-/);
    for (const label of ["ALPHA", "BRAVO", "CHARLIE"]) {
      expect(timeline).toContain(label);
    }
    // The answer names the second scene's word and its time.
    expect(answer).toMatch(/BRAVO/);
    expect(answer).toMatch(/0:0[4-7]/);
  });
});
