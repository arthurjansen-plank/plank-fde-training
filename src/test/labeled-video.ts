import { execFileSync } from "node:child_process";
import path from "node:path";

import { chromium } from "playwright-core";

// A recording with one labeled scene after another, for the video live test
// and for trying npm run video by hand: Chrome draws each scene (a coloured
// slide with a big word), and ffmpeg holds each for `seconds` and joins them.
// Needs the installed Chrome and ffmpeg.

export const SCENES = [
  { label: "ALPHA", colour: "#1d4ed8" },
  { label: "BRAVO", colour: "#15803d" },
  { label: "CHARLIE", colour: "#b91c1c" },
];

export async function labeledVideo(
  dir: string,
  { seconds = 4, scenes = SCENES } = {},
): Promise<string> {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const slides: string[] = [];
  try {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 720 },
    });
    for (const [i, scene] of scenes.entries()) {
      await page.setContent(
        `<body style="margin:0;height:100vh;display:grid;place-items:center;background:${scene.colour};font:bold 160px sans-serif;color:white">
          <div style="text-align:center">${scene.label}<div style="font-size:40px;font-weight:normal">Scene ${i + 1}</div></div>
        </body>`,
      );
      const slide = path.join(dir, `scene-${i + 1}.png`);
      await page.screenshot({ path: slide });
      slides.push(slide);
    }
  } finally {
    await browser.close();
  }

  const video = path.join(dir, "walk.mp4");
  execFileSync("ffmpeg", [
    ...["-hide_banner", "-loglevel", "error", "-y"],
    ...slides.flatMap((slide) => [
      "-loop",
      "1",
      "-t",
      String(seconds),
      "-i",
      slide,
    ]),
    "-filter_complex",
    `${slides.map((_, i) => `[${i}]`).join("")}concat=n=${slides.length}:v=1:a=0,format=yuv420p`,
    "-r",
    "10",
    video,
  ]);
  return video;
}
