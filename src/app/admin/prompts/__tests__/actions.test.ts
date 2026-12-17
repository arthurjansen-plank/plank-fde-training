import { beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({ io: async () => {}, refresh }));
const refused = vi.hoisted(() => ({
  current: undefined as string | undefined,
}));
const refuseAdmin = vi.hoisted(() => vi.fn(async () => refused.current));
vi.mock("@/lib/admin", () => ({ refuseAdmin }));

import { query } from "@/lib/db";
import { SYSTEM, versions } from "@/lib/prompts";

import { addPrompt, saveSplit } from "../actions";

beforeEach(async () => {
  await query("DELETE FROM prompts");
  refresh.mockReset();
  refused.current = undefined;
});

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}
const shares = async () => (await versions(SYSTEM)).map((v) => v.share);
const VERSION = { text: "Be brief.", note: "Shorter" };

describe("addPrompt", () => {
  it("adds a version and shows the page again", async () => {
    expect(await addPrompt({}, form(VERSION))).toEqual({});
    expect(await versions(SYSTEM)).toMatchObject([
      {},
      { ...VERSION, share: 0 },
    ]);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("keeps what was typed when the password is wrong, never the password", async () => {
    refused.current = "That isn't the admin password.";
    const state = await addPrompt({}, form({ ...VERSION, password: "guess" }));
    expect(refuseAdmin).toHaveBeenLastCalledWith("guess");
    expect(state).toEqual({ error: refused.current, values: VERSION });
    expect(await versions(SYSTEM)).toHaveLength(1);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("says what is missing", async () => {
    expect((await addPrompt({}, form({ text: "Hi" }))).error).toBe(
      "Say what changed.",
    );
    expect((await addPrompt({}, form({ note: "Hi" }))).error).toBe(
      "Write the prompt.",
    );
  });
});

describe("saveSplit", () => {
  beforeEach(async () => {
    await addPrompt({}, form(VERSION));
    refresh.mockReset();
  });

  it("saves a split, and rolls back", async () => {
    expect(
      await saveSplit({}, form({ "share-1": "50", "share-2": "50" })),
    ).toEqual({});
    expect(await shares()).toEqual([50, 50]);
    await saveSplit({}, form({ "share-1": "100", "share-2": "0" }));
    expect(await shares()).toEqual([100, 0]);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it.each([
    [{ "share-1": "50", "share-2": "40" }, "add up to 90"],
    [{ "share-1": "100", "share-2": "" }, "whole number"],
    [{ "share-1": "all", "share-2": "0" }, "whole number"],
    [{ "share-9": "100" }, "no version 9"],
    [{}, "add up to 0"],
  ])("refuses %j and keeps it on screen", async (fields, why) => {
    const state = await saveSplit({}, form(fields));
    expect(state.error).toContain(why);
    expect(Object.values(state.values ?? {})).toEqual(Object.values(fields));
    expect(await shares()).toEqual([100, 0]);
  });

  it("saves nothing with the wrong password", async () => {
    refused.current = "No.";
    const state = await saveSplit({}, form({ "share-2": "100" }));
    expect(state).toEqual({ error: "No.", values: { 2: "100" } });
    expect(await shares()).toEqual([100, 0]);
  });
});
