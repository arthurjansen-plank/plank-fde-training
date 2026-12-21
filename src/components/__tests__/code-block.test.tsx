import { describe, expect, it } from "vitest";

import { copyLabel, copyText } from "@/components/code-block";

describe("CodeBlock copy", () => {
  it("copies, and says false instead of throwing", async () => {
    await expect(copyText("x", { writeText: async () => {} })).resolves.toBe(
      true,
    );
    await expect(copyText("x", undefined)).resolves.toBe(false);
    await expect(
      copyText("x", {
        writeText: () => Promise.reject(new Error("denied")),
      }),
    ).resolves.toBe(false);

    expect(copyLabel(true)).toBe("Copied");
    expect(copyLabel(false)).toBe("Copy failed");
    expect(copyLabel(null)).toBe("Copy");
  });
});
