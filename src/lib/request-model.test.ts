import { describe, expect, it } from "vitest";

import { nextStatuses, parseRequestFilters } from "@/lib/request-model";

describe("parseRequestFilters", () => {
  it("reads a known team and status", () => {
    expect(
      parseRequestFilters({ team: "finance", status: "in_progress" }),
    ).toEqual({ team: "finance", status: "in_progress" });
  });

  it("ignores unknown values and unknown keys", () => {
    expect(
      parseRequestFilters({ team: "legal", status: "lost", page: "2" }),
    ).toEqual({ team: undefined, status: undefined });
  });

  it("uses the first value of a repeated key", () => {
    expect(parseRequestFilters({ team: ["support", "finance"] })).toEqual({
      team: "support",
      status: undefined,
    });
  });

  it("gives no filters for input that is not an object", () => {
    expect(parseRequestFilters(null)).toEqual({});
    expect(parseRequestFilters("team=finance")).toEqual({});
  });
});

describe("nextStatuses", () => {
  it("lists every status but the current one", () => {
    expect(nextStatuses("open")).toEqual(["in_progress", "done"]);
    expect(nextStatuses("in_progress")).toEqual(["open", "done"]);
    expect(nextStatuses("done")).toEqual(["open", "in_progress"]);
  });
});
