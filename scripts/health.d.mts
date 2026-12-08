// Types for scripts/health.mjs, so its tests are type-checked.

export type HealthBody = {
  status?: string;
  commit?: string;
  database?: string;
};

export type HealthResult = {
  ok: boolean;
  status: number | null;
  ms: number;
  body: HealthBody | null;
  reason?: "unreachable" | "timed out";
};

export const DEFAULT_URL: string;
export const TIMEOUT_MS: number;
export function parseArgs(argv: string[]): { url: string };
export function checkHealth(
  base: string,
  fetchImpl?: (url: string, init?: RequestInit) => Promise<Response>,
): Promise<HealthResult>;
export function formatResult(result: HealthResult): string;
