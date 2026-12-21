import { describe, expect, it } from "vitest";

import { EVERY_SECONDS, MAX_FRAMES } from "@/lib/video";

import { readArgs } from "../video";

describe("readArgs", () => {
  it("a question without --ask is refused", () => {
    expect(() => readArgs(["clip.mp4", "What happened?"])).toThrow(
      /put the question after --ask/,
    );
    expect(() => readArgs(["clip.mp4", "What happened?"])).toThrow(/Usage:/);
  });

  it.each(["", "   "])("refuses a blank --ask (%j)", (ask) => {
    expect(() => readArgs(["clip.mp4", "--ask", ask])).toThrow(/Usage:/);
  });

  it.each([
    [[]],
    [["clip.mp4", "--every", "0"]],
    [["clip.mp4", "--limit", "1.5"]],
    [["clip.mp4", "--nope"]],
  ])("answers %j with the usage line", (argv) => {
    expect(() => readArgs(argv)).toThrow(/Usage:/);
  });

  it("fills in the defaults", () => {
    expect(readArgs(["clip.mp4"])).toEqual({
      file: "clip.mp4",
      every: EVERY_SECONDS,
      limit: MAX_FRAMES,
      ask: undefined,
      model: "claude-haiku-5-5",
    });
  });

  it("reads every option", () => {
    const argv = ["clip.mp4", "--every", "2", "--limit", "30"];
    argv.push("--ask", "What happened?", "--model", "some-model");
    expect(readArgs(argv)).toEqual({
      file: "clip.mp4",
      every: 2,
      limit: 30,
      ask: "What happened?",
      model: "some-model",
    });
  });
});
