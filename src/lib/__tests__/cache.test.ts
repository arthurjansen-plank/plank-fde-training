import { beforeEach, describe, expect, it, vi } from "vitest";

import { cached, cacheSummary, clearCache } from "@/lib/cache";
import { currentTenant, withTrace } from "@/lib/tracing";

let time = 0;
const now = () => time;
const read = (key: string, fetch: () => Promise<string>) =>
  cached(key, 1_000, fetch, { now });
// Lets a background replacement finish.
const settle = () => new Promise((done) => setTimeout(done, 0));

beforeEach(() => {
  time = 0;
  clearCache();
});

describe("cached", () => {
  it("a miss, a hit, a stale read, then the new value", async () => {
    let finish: (value: string) => void = () => {};
    const fetch = vi
      .fn<() => Promise<string>>()
      .mockResolvedValueOnce("old")
      .mockImplementationOnce(
        () => new Promise((resolve) => (finish = resolve)),
      );

    await expect(read("a", fetch)).resolves.toEqual({ value: "old", at: 0 });
    expect(fetch).toHaveBeenCalledTimes(1);

    time = 1_000;
    await expect(read("a", fetch)).resolves.toEqual({ value: "old", at: 0 });
    expect(fetch).toHaveBeenCalledTimes(1);

    time = 1_001;
    await expect(read("a", fetch)).resolves.toEqual({ value: "old", at: 0 });
    await expect(read("a", fetch)).resolves.toEqual({ value: "old", at: 0 });
    expect(fetch).toHaveBeenCalledTimes(2);

    time = 1_200;
    finish("new");
    await settle();
    await expect(read("a", fetch)).resolves.toEqual({
      value: "new",
      at: 1_200,
    });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("a failed replacement keeps the old value", async () => {
    const fetch = vi
      .fn<() => Promise<string>>()
      .mockResolvedValueOnce("old")
      .mockRejectedValue(new Error("down"));
    await read("a", fetch);

    time = 2_000;
    await expect(read("a", fetch)).resolves.toEqual({ value: "old", at: 0 });
    await settle();
    await expect(read("a", fetch)).resolves.toEqual({ value: "old", at: 0 });
    // The failed one is over, so this stale read tried again.
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("never caches an error", async () => {
    const fetch = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error("down"))
      .mockResolvedValue("up");
    await expect(read("a", fetch)).rejects.toThrow("down");
    await expect(read("a", fetch)).resolves.toEqual({ value: "up", at: 0 });
  });

  it("shares one fetch between concurrent misses", async () => {
    const fetch = vi.fn(async () => "page");
    await Promise.all([read("a", fetch), read("a", fetch)]);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(cacheSummary()).toMatchObject({ reads: 2, misses: 2 });
  });

  it("fetches again when the shared fetch fails", async () => {
    const fetch = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error("aborted"))
      .mockResolvedValue("up");
    const first = read("a", fetch);
    const second = read("a", fetch);
    await expect(first).rejects.toThrow("aborted");
    await expect(second).resolves.toMatchObject({ value: "up" });
  });

  it("stops waiting on a shared fetch when the caller aborts", async () => {
    const fetch = () => new Promise<string>(() => {});
    void read("a", fetch);
    const caller = new AbortController();
    const options = { now, signal: caller.signal };
    const waiting = cached("a", 1_000, fetch, options);
    caller.abort(new Error("gave up"));
    await expect(waiting).rejects.toThrow("gave up");
  });

  it("keys by tenant", async () => {
    const fetch = vi.fn(async () => currentTenant());
    const as = (tenant: string) =>
      withTrace({ tenant, name: "chat" }, () => read("a", fetch));

    await expect(as("one")).resolves.toMatchObject({ value: "one" });
    await expect(as("two")).resolves.toMatchObject({ value: "two" });
    await expect(as("one")).resolves.toMatchObject({ value: "one" });
    await expect(read("a", fetch)).resolves.toMatchObject({ value: "none" });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("keeps 500 entries, dropping the oldest first", async () => {
    const fetch = vi.fn(async () => "page");
    for (let i = 0; i <= 500; i += 1) await read(`k${i}`, fetch);
    fetch.mockClear();

    await read("k1", fetch);
    expect(fetch).not.toHaveBeenCalled();
    await read("k0", fetch);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe("cacheSummary", () => {
  it("summarizes the reads", async () => {
    expect(cacheSummary()).toEqual({
      reads: 0,
      hits: 0,
      stale: 0,
      misses: 0,
      hitRate: 0,
      medianAgeMs: 0,
    });
    const fetch = async () => "page";
    await read("a", fetch); // miss, age 0
    time = 400;
    await read("a", fetch); // hit, age 400
    time = 600;
    await read("a", fetch); // hit, age 600
    time = 3_000;
    await read("a", fetch); // stale, age 3000

    expect(cacheSummary()).toEqual({
      reads: 4,
      hits: 2,
      stale: 1,
      misses: 1,
      hitRate: 0.75,
      medianAgeMs: 500,
    });
  });

  it("covers the last 1,000 reads", async () => {
    const fetch = async () => "page";
    for (let i = 0; i <= 1_000; i += 1) await read("a", fetch);
    expect(cacheSummary()).toMatchObject({
      reads: 1_000,
      misses: 0,
      hitRate: 1,
    });
  });
});
