// A sliding-window rate limit, in memory: at most `limit` hits per key in any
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
