import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

describe("the extract:eval command", () => {
  // Refused before Chrome or a model starts, so this needs neither.
  it("exits 1 naming --only when it is empty", { timeout: 60_000 }, () => {
    const script = fileURLToPath(
      new URL("../extract-eval.ts", import.meta.url),
    );
    const { status, stderr } = spawnSync(
      process.execPath,
      ["--import", "tsx", script, "--only", ""],
      { encoding: "utf8", timeout: 50_000 },
    );
    expect(stderr).toMatch(/--only needs/);
    expect(status).toBe(1);
  });
});
