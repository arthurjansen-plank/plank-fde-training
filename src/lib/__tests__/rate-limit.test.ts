import { describe, expect, it } from "vitest";

import { allow, rateLimiter } from "../rate-limit";

describe("rateLimiter", () => {
  it("allows the limit within the window, then says when to retry", () => {
    let time = 0;
    const limiter = rateLimiter({
      limit: 2,
      windowMs: 60_000,
      now: () => time,
    });
    expect(limiter.hit("a")).toEqual({ ok: true, remaining: 1 });
    time = 10_000;
    expect(limiter.hit("a")).toEqual({ ok: true, remaining: 0 });
    time = 20_000;
    expect(limiter.hit("a")).toEqual({ ok: false, retryAfterSeconds: 40 });
    // Another visitor has its own count.
    expect(limiter.hit("b").ok).toBe(true);
  });

  it("lets a key in again once its oldest hit leaves the window", () => {
    let time = 0;
    const limiter = rateLimiter({ limit: 1, windowMs: 1_000, now: () => time });
    expect(limiter.hit("a").ok).toBe(true);
    time = 999;
    expect(limiter.hit("a")).toEqual({ ok: false, retryAfterSeconds: 1 });
    time = 1_001;
    expect(limiter.hit("a").ok).toBe(true);
  });

  it("refuses a limit below 1", () => {
    const make = () => rateLimiter({ limit: 0, windowMs: 1_000 });
    expect(make).toThrow(RangeError);
    expect(make).toThrow(/limit/);
  });

  it("refuses a window of 0", () => {
    const make = () => rateLimiter({ limit: 5, windowMs: 0 });
    expect(make).toThrow(RangeError);
    expect(make).toThrow(/windowMs/);
  });
});

describe("allow", () => {
  // 20 per 5 minutes, as the chat: a token every 15 seconds.
  const CHAT = { limit: 20, per: 300_000 };

  it("lets a burst of the limit in, then says when the next token comes", () => {
    for (let i = 0; i < 20; i++) {
      expect(allow("burst", CHAT, 0)).toEqual({ ok: true, remaining: 19 - i });
    }
    expect(allow("burst", CHAT, 0)).toEqual({
      ok: false,
      retryAfterSeconds: 15,
    });
    expect(allow("someone else", CHAT, 0).ok).toBe(true);
  });

  it("fills one token at a time, and asking while empty costs nothing", () => {
    for (let i = 0; i < 20; i++) allow("refill", CHAT, 0);
    expect(allow("refill", CHAT, 10_000)).toEqual({
      ok: false,
      retryAfterSeconds: 5,
    });
    expect(allow("refill", CHAT, 15_000).ok).toBe(true);
    expect(allow("refill", CHAT, 15_000).ok).toBe(false);
  });

  it.each([
    [3, 1_000],
    [7, 60_000],
    [9, 300_000],
  ])("lets exactly %i in per %i ms, at a real clock's time", (limit, per) => {
    const key = `fraction ${limit}`;
    const hits = Array.from(
      { length: limit + 1 },
      () => allow(key, { limit, per }, 1_797_530_000_123).ok,
    );
    expect(hits).toEqual([...Array(limit).fill(true), false]);
  });

  it("never holds more than the limit", () => {
    allow("idle", CHAT, 0);
    expect(allow("idle", CHAT, 86_400_000)).toEqual({
      ok: true,
      remaining: 19,
    });
  });
});
