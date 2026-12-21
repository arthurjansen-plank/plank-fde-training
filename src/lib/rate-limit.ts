// Two rate limits, in memory. allow() is a token bucket, for a person who
// comes back in bursts; rateLimiter() is a strict count, for work that is
// expensive or must not be guessed at.
//
// A sliding-window rate limit: at most `limit` hits per key in any
// `windowMs`. Each server instance keeps its own counts (on Vercel, one per
// function instance), so it caps bursts rather than guaranteeing a total; a
// shared store (Postgres, Vercel KV) is the durable fix.

export type RateLimitResult =
  { ok: true; remaining: number } | { ok: false; retryAfterSeconds: number };

export function rateLimiter(options: {
  limit: number;
  windowMs: number;
  now?: () => number;
}) {
  // Checked here so that a wrong setting fails at start-up, not as a
  // Retry-After of NaN on the first hit.
  for (const name of ["limit", "windowMs"] as const) {
    const value = options[name];
    if (!Number.isInteger(value) || value <= 0) {
      throw new RangeError(
        `rateLimiter: ${name} must be a whole number above 0, got ${value}`,
      );
    }
  }
  const now = options.now ?? Date.now;
  const hits = new Map<string, number[]>();

  return {
    // Counts a hit for the key, unless it is over the limit.
    hit(key: string): RateLimitResult {
      const time = now();
      const recent = (hits.get(key) ?? []).filter(
        (at) => at > time - options.windowMs,
      );
      if (recent.length >= options.limit) {
        hits.set(key, recent);
        const retryAfterMs = recent[0] + options.windowMs - time;
        return {
          ok: false,
          retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)),
        };
      }
      recent.push(time);
      hits.set(key, recent);
      // Forget keys with no recent hits, so the map doesn't grow forever.
      if (hits.size > 10_000) {
        for (const [k, times] of hits) {
          if (times.every((at) => at <= time - options.windowMs))
            hits.delete(k);
        }
      }
      return { ok: true, remaining: options.limit - recent.length };
    },
  };
}

// --- token bucket ------------------------------------------------------------

// When each key's bucket is full again; a key that isn't here has a full one.
const fullAt = new Map<string, number>();
const MAX_BUCKETS = 10_000;

// Takes one token from the key's bucket, if it has one. The bucket holds
// `limit` tokens and starts full, so that many hits may come at once; after
// that one more is let in every per / limit ms, instead of all of them when a
// window ends.
export function allow(
  key: string,
  { limit, per }: { limit: number; per: number },
  time = Date.now(),
): RateLimitResult {
  const refill = per / limit;
  // How long the bucket would take to fill up after this hit.
  const toFull = Math.max(0, (fullAt.get(key) ?? 0) - time) + refill;
  // A millisecond of slack: per / limit may be a fraction, and its rounding
  // must not cost the last hit.
  if (toFull > per + 1) {
    const seconds = Math.ceil((toFull - per) / 1000);
    return { ok: false, retryAfterSeconds: Math.max(1, seconds) };
  }
  fullAt.set(key, time + toFull);
  if (fullAt.size > MAX_BUCKETS) {
    for (const [k, at] of fullAt) if (at <= time) fullAt.delete(k);
  }
  return { ok: true, remaining: Math.floor((per - toFull) / refill) };
}
