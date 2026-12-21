import { describe, expect, it } from "vitest";

import { extractFrames } from "@/lib/video";

// Arguments refused before ffmpeg runs, so no ffmpeg is needed here.

describe("extractFrames arguments", () => {
  it("refuses an infinite every or limit", async () => {
    for (const options of [{ every: Infinity }, { limit: Infinity }]) {
      await expect(extractFrames("missing.mp4", options)).rejects.toThrow(
        RangeError,
      );
    }
  });
});
