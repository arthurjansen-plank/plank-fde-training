import { describe, expect, it } from "vitest";

import { rateLimiter } from "../rate-limit";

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
});
