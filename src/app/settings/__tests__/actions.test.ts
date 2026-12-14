import { refresh } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { listMemories, remember } from "@/lib/memory";

import { forgetAllMemories, forgetMemory } from "../actions";

// The caller is whoever the visitor cookie says; refresh() only works inside
// a real Server Function, so both are replaced. The memories are real rows
// in the in-memory Postgres.
const cookie = vi.hoisted(() => ({ visitor: undefined as string | undefined }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "visitor" && cookie.visitor
        ? { name, value: cookie.visitor }
        : undefined,
  }),
}));
vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/cache")>()),
  refresh: vi.fn(),
}));

const ME = "1a2b3c4d-0000-4000-8000-0000000000aa";
const OTHER = "1a2b3c4d-0000-4000-8000-0000000000bb";

async function fill() {
  for (const visitor of [ME, OTHER]) {
    const all = await listMemories(visitor);
    for (const m of all)
      await import("@/lib/memory").then((x) => x.forget(visitor, m.id));
    await remember(visitor, {
      kind: "entity",
      text: `Works on Finance (${visitor}).`,
    });
    await remember(visitor, {
      kind: "preference",
      text: `Wants short answers (${visitor}).`,
    });
  }
}

describe("the settings Server Functions", () => {
  beforeEach(async () => {
    await fill();
    cookie.visitor = ME;
    vi.mocked(refresh).mockClear();
  });

  it("forgets one of the caller's memories, then refreshes the page", async () => {
    const [first] = await listMemories(ME);
    await forgetMemory(first.id);
    expect((await listMemories(ME)).map((m) => m.id)).not.toContain(first.id);
    expect(await listMemories(ME)).toHaveLength(1);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("never forgets someone else's memory", async () => {
    const [theirs] = await listMemories(OTHER);
    await forgetMemory(theirs.id);
    expect(await listMemories(OTHER)).toHaveLength(2);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("ignores an id that is not a UUID", async () => {
    await forgetMemory("'; DELETE FROM memories; --");
    expect(await listMemories(ME)).toHaveLength(2);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("forgets all of the caller's memories and keeps everyone else's", async () => {
    await forgetAllMemories();
    expect(await listMemories(ME)).toEqual([]);
    expect(await listMemories(OTHER)).toHaveLength(2);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("does nothing for a caller with no visitor cookie", async () => {
    cookie.visitor = undefined;
    const [first] = await listMemories(ME);
    await forgetMemory(first.id);
    await forgetAllMemories();
    expect(await listMemories(ME)).toHaveLength(2);
    expect(refresh).not.toHaveBeenCalled();
  });
});
