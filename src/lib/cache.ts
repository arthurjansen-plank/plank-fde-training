import { currentCaller } from "@/lib/tracing";

// Saves repeat reads of public pages: a cache per caller, in memory, with
// stale-while-revalidate. A value older than asked is still returned at once,
// while one replacement is fetched in the background. Errors are never kept.

const MAX_ENTRIES = 500;
const MAX_READS = 1_000;

// A value and when it was fetched, in ms since 1970.
export type Cached<T> = { value: T; at: number };

type Outcome = "hit" | "stale" | "miss";

const entries = new Map<string, Cached<unknown>>();
const refreshing = new Set<string>();
const reads: { outcome: Outcome; ageMs: number }[] = [];
// The first fetch of each key still running, shared by reads of the same key.
const missing = new Map<string, Promise<Cached<unknown>>>();

function store<T>(id: string, value: T, at: number): Cached<T> {
  const entry = { value, at };
  // Deleted first, so a replaced value counts as the newest.
  entries.delete(id);
  entries.set(id, entry);
  if (entries.size > MAX_ENTRIES) {
    entries.delete(entries.keys().next().value!);
  }
  return entry;
}

function log(outcome: Outcome, ageMs: number) {
  reads.push({ outcome, ageMs });
  if (reads.length > MAX_READS) reads.shift();
}

// Waits for `promise`, or stops as soon as the caller's signal aborts.
function abortable<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason);
    if (signal.aborted) abort();
    else signal.addEventListener("abort", abort, { once: true });
    promise
      .then(resolve, reject)
      .finally(() => signal.removeEventListener("abort", abort));
  });
}

// `fetch` is told whether it runs in the background, where nobody waits for it
// and the caller's abort signal no longer applies.
export async function cached<T>(
  key: string,
  maxAgeMs: number,
  fetch: (background: boolean) => Promise<T>,
  { now = Date.now, signal }: { now?: () => number; signal?: AbortSignal } = {},
): Promise<Cached<T>> {
  const id = JSON.stringify([currentCaller(), key]);
  const found = entries.get(id) as Cached<T> | undefined;
  if (!found) {
    let first = missing.get(id) as Promise<Cached<T>> | undefined;
    let entry: Cached<T>;
    if (first) {
      try {
        entry = await abortable(first, signal);
      } catch {
        signal?.throwIfAborted();
        // The other read's fetch failed, maybe because its caller gave up.
        return cached(key, maxAgeMs, fetch, { now, signal });
      }
    } else {
      first = fetch(false)
        .then((value) => store(id, value, now()))
        .finally(() => missing.delete(id));
      missing.set(id, first);
      entry = await first;
    }
    log("miss", 0);
    return entry;
  }

  const ageMs = now() - found.at;
  const stale = ageMs > maxAgeMs;
  log(stale ? "stale" : "hit", ageMs);
  if (stale && !refreshing.has(id)) {
    refreshing.add(id);
    void (async () => {
      try {
        store(id, await fetch(true), now());
      } catch {
        // The old value stays; the next stale read tries again.
      } finally {
        refreshing.delete(id);
      }
    })();
  }
  return found;
}

// The last 1,000 reads. A miss that failed served nothing, so it isn't one.
export function cacheSummary() {
  const count = (outcome: Outcome) =>
    reads.filter((read) => read.outcome === outcome).length;
  const hits = count("hit");
  const stale = count("stale");
  const ages = reads.map((read) => read.ageMs).sort((a, b) => a - b);
  const middle = Math.floor(ages.length / 2);
  return {
    reads: reads.length,
    hits,
    stale,
    misses: count("miss"),
    hitRate: reads.length ? (hits + stale) / reads.length : 0,
    medianAgeMs: !ages.length
      ? 0
      : ages.length % 2
        ? ages[middle]
        : (ages[middle - 1] + ages[middle]) / 2,
  };
}

// Empties the cache and its log, for tests.
export function clearCache() {
  entries.clear();
  refreshing.clear();
  missing.clear();
  reads.length = 0;
}
