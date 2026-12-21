import { describe, expect, it } from "vitest";

import { HELP } from "@/lib/chat";

import { readFlags, run } from "../chat";

describe("chat flags", () => {
  it("--help asks for the help, not a chat", () => {
    expect(readFlags(["--help"])).toEqual({ help: true });
    expect(readFlags(["--model", "x"])).toEqual({
      help: false,
      flags: { model: "x" },
    });
  });

  it("-h asks for the help too", () => {
    expect(readFlags(["-h"])).toEqual({ help: true });
  });

  it("prints the help alone and exits 0", () => {
    expect(run(["--help"])).toEqual({ code: 0, out: HELP });
  });

  it("prints the error, then the help, and exits 1 on a bad flag", () => {
    expect(run(["--nope"])).toEqual({
      code: 1,
      out: expect.stringMatching(/^Unknown option '--nope'/),
    });
    expect(run(["--effort", "max"])).toEqual({
      code: 1,
      out: `--effort must be low, medium, high.\n${HELP}`,
    });
  });
});
