import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ io: async () => {} }));

import { query } from "@/lib/db";
import {
  addVersion,
  bucketOf,
  promptAt,
  promptOf,
  setShares,
  SplitError,
  SYSTEM,
  versions,
} from "@/lib/prompts";
import { SYSTEM_PROMPT } from "@/lib/system-prompt";

beforeEach(async () => {
  await query("DELETE FROM prompts");
});

const shares = async () =>
  Object.fromEntries(
    (await versions(SYSTEM)).map(({ version, share }) => [version, share]),
  );

describe("versions", () => {
  it("starts with version 1 from the code, with all the traffic", async () => {
    expect(await versions(SYSTEM)).toMatchObject([
      { version: 1, text: SYSTEM_PROMPT, share: 100 },
    ]);
  });

  it("seeds once when two first requests come at once", async () => {
    const [a, b] = await Promise.all([
      promptOf(SYSTEM, "visitor-1"),
      promptOf(SYSTEM, "visitor-2"),
    ]);
    expect([a.label, b.label]).toEqual([`${SYSTEM}@1`, `${SYSTEM}@1`]);
    expect(await query("SELECT version FROM prompts")).toHaveLength(1);
  });
});

describe("addVersion", () => {
  it("adds the next version without traffic, even on an empty table", async () => {
    expect(await addVersion(SYSTEM, " Be brief. ", "Shorter")).toBe(2);
    expect(await addVersion(SYSTEM, "Be kind.", "Kinder")).toBe(3);
    expect(await versions(SYSTEM)).toMatchObject([
      { version: 1, share: 100 },
      { version: 2, text: "Be brief.", note: "Shorter", share: 0 },
      { version: 3, share: 0 },
    ]);
    expect((await promptOf(SYSTEM, "visitor-1")).text).toBe(SYSTEM_PROMPT);
  });

  it("refuses an empty prompt or note", async () => {
    await expect(addVersion(SYSTEM, " ", "Empty")).rejects.toThrow();
    await expect(addVersion(SYSTEM, "Text", "")).rejects.toThrow();
  });
});

describe("setShares", () => {
  beforeEach(async () => {
    await addVersion(SYSTEM, "Be brief.", "Shorter");
  });

  it("saves a split, and gives a version left out 0", async () => {
    await setShares(SYSTEM, { 1: 50, 2: 50 });
    expect(await shares()).toEqual({ 1: 50, 2: 50 });
    await setShares(SYSTEM, { 1: 100 });
    expect(await shares()).toEqual({ 1: 100, 2: 0 });
  });

  it("refuses a split that names a version twice", async () => {
    const split = { "1": 50, "01": 50 };
    const saving = setShares(SYSTEM, split);
    await expect(saving).rejects.toThrow(SplitError);
    await expect(saving).rejects.toThrow("Version 1 is named twice.");
    expect(await shares()).toEqual({ 1: 100, 2: 0 });
  });

  it.each([
    ["add up to 90", { 1: 50, 2: 40 }, "add up to 90"],
    ["add up to 110", { 1: 60, 2: 50 }, "add up to 110"],
    ["are missing", {}, "add up to 0"],
    ["go below 0", { 1: 150, 2: -50 }, "from 0 to 100"],
    ["are not whole", { 1: 50.5, 2: 49.5 }, "from 0 to 100"],
    ["are not numbers", { 1: NaN, 2: 100 }, "from 0 to 100"],
    ["name no version", { 1: 50, 7: 50 }, "no version 7"],
  ])("refuses shares that %s, and changes nothing", async (_, split, why) => {
    const saving = setShares(SYSTEM, split);
    await expect(saving).rejects.toThrow(SplitError);
    await expect(saving).rejects.toThrow(why);
    expect(await shares()).toEqual({ 1: 100, 2: 0 });
  });
});

describe("promptOf", () => {
  it("splits 200 visitors at 50/50, more than 60 on each version", async () => {
    await addVersion(SYSTEM, "Be brief.", "Shorter");
    await setShares(SYSTEM, { 1: 50, 2: 50 });
    const count: Record<string, number> = {};
    for (let i = 0; i < 200; i += 1) {
      const { label } = await promptOf(SYSTEM, `visitor-${i}`);
      count[label] = (count[label] ?? 0) + 1;
    }
    expect(Object.keys(count).sort()).toEqual([`${SYSTEM}@1`, `${SYSTEM}@2`]);
    for (const visitors of Object.values(count)) {
      expect(visitors).toBeGreaterThan(60);
    }
  });

  it("gives the same visitor the same version, and its text", async () => {
    await addVersion(SYSTEM, "Be brief.", "Shorter");
    await setShares(SYSTEM, { 1: 50, 2: 50 });
    const first = await promptOf(SYSTEM, "visitor-1");
    for (let i = 0; i < 5; i += 1) {
      expect(await promptOf(SYSTEM, "visitor-1")).toEqual(first);
    }
    await setShares(SYSTEM, { 2: 100 });
    expect(await promptOf(SYSTEM, "visitor-1")).toEqual({
      text: "Be brief.",
      label: `${SYSTEM}@2`,
    });
  });

  it("answers with the prompt in the code when the table can't be used", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const code = { text: SYSTEM_PROMPT, label: `${SYSTEM}@code` };
    await versions(SYSTEM);
    // No version has traffic: only a hand in the database can do this.
    await query("UPDATE prompts SET share = 0");
    expect(await promptOf(SYSTEM, "visitor-1")).toEqual(code);
    expect(await promptOf(SYSTEM, "visitor-1", 0)).toEqual(code);
    expect(log).toHaveBeenCalledTimes(2);
    log.mockRestore();
  });
});

describe("promptAt", () => {
  it("gives the version a label names, even without traffic", async () => {
    await addVersion(SYSTEM, "Be brief.", "Shorter");
    const label = `${SYSTEM}@2`;
    expect(await promptAt(label)).toEqual({ text: "Be brief.", label });
  });

  it.each(["workbot/system@9", "workbot/system", "other@1", ""])(
    "refuses %j, and says which there are",
    async (label) => {
      await expect(promptAt(label)).rejects.toThrow(
        "There is: workbot/system@1.",
      );
    },
  );
});

describe("bucketOf", () => {
  it("is FNV-1a, so a visitor keeps their bucket across releases", () => {
    // Worked out apart: FNV-1a of "a:b" on 32 bits is 0x08bd8540.
    expect(bucketOf("a", "b")).toBe(0x08bd8540 % 100);
    expect(bucketOf("other", "b")).not.toBe(bucketOf("a", "b"));
  });
});
