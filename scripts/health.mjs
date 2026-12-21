// npm run health: calls /api/health and prints one line, such as
//   ✓ app up · ✓ database ok · commit ec18923 · 200 in 18 ms
// It exits with code 1 unless the answer is a 200 with the health JSON saying the
// database is ok, so scripts and CI can use it.
//
//   npm run health                       checks http://localhost:3000
//   npm run health -- --url <base>       checks another deployment
//
// No install needed elsewhere: curl -s <base>/api/health gives the same JSON.

import { pathToFileURL } from "node:url";

export const DEFAULT_URL = "http://localhost:3000";
export const TIMEOUT_MS = 10_000;

// Reads --url <base> or --url=<base>; anything else is an error.
export function parseArgs(argv) {
  let url = DEFAULT_URL;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--url" && argv[i + 1]) url = argv[++i];
    else if (arg.startsWith("--url=")) url = arg.slice("--url=".length);
    else throw new Error(`Unknown argument: ${arg}. Use --url <base>.`);
  }
  if (!/^https?:\/\//.test(url)) {
    throw new Error(`--url must start with http:// or https://, got ${url}`);
  }
  return { url: url.replace(/\/+$/, "") };
}

// Calls <base>/api/health. Never throws: a network failure or a timeout
// comes back as { ok: false } with the reason.
export async function checkHealth(base, fetchImpl = fetch) {
  const started = performance.now();
  try {
    const res = await fetchImpl(`${base}/api/health`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { accept: "application/json" },
    });
    const ms = Math.round(performance.now() - started);
    const body = await res.json().catch(() => null);
    // A 200 alone isn't enough: a wrong --url or a proxy can answer 200 too.
    const ok = res.status === 200 && body?.database === "ok";
    return { ok, status: res.status, ms, body };
  } catch (error) {
    const ms = Math.round(performance.now() - started);
    const reason = error?.name === "TimeoutError" ? "timed out" : "unreachable";
    return { ok: false, status: null, ms, body: null, reason };
  }
}

// The one line to print for a result.
export function formatResult(result) {
  if (result.status === null) {
    return `✗ app ${result.reason} · no answer in ${result.ms} ms`;
  }
  const { body, status, ms } = result;
  const database = body?.database;
  const parts = [
    "✓ app up",
    database === "ok"
      ? "✓ database ok"
      : database
        ? `✗ database ${database}`
        : "✗ unexpected answer",
    ...(body?.commit ? [`commit ${body.commit}`] : []),
    `${status} in ${ms} ms`,
  ];
  return parts.join(" · ");
}

async function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    return 2;
  }
  const result = await checkHealth(args.url);
  console.log(`${formatResult(result)}  (${args.url})`);
  return result.ok ? 0 : 1;
}

// Runs only as a command, not when a test imports this file.
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  process.exitCode = await main();
}
