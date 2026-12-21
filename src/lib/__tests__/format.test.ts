import { describe, expect, it } from "vitest";

import { formatFiledAt } from "@/lib/format";

describe("formatFiledAt", () => {
  it("returns text that is not a date as it is", () => {
    expect(formatFiledAt("not a date")).toBe("not a date");
  });

  it("formats an ISO date in UTC", () => {
    expect(formatFiledAt("2026-12-08T14:32:20.000Z")).toBe(
      "Dec 8, 2026, 2:32 PM",
    );
  });
});
