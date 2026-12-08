import { config } from "@/lib/config";
import { checkDatabase } from "@/lib/db";

// The health check, shared by GET /api/health and the /health page, so both
// run the same single `select 1` and can't disagree.

export type HealthResponse = {
  status: "ok" | "error";
  commit: string;
  database: "ok" | "unreachable";
};

export type Health = {
  // The JSON body /api/health sends.
  body: HealthResponse;
  // 200 when the database answers, 503 when it doesn't.
  httpStatus: 200 | 503;
  // How long the database check took, in whole milliseconds.
  databaseMs: number;
  environment: typeof config.environment;
};

export async function getHealth(): Promise<Health> {
  const started = performance.now();
  const databaseUp = await checkDatabase();
  const databaseMs = Math.round(performance.now() - started);

  return {
    body: {
      status: databaseUp ? "ok" : "error",
      commit: config.deployment.commit,
      database: databaseUp ? "ok" : "unreachable",
    },
    httpStatus: databaseUp ? 200 : 503,
    databaseMs,
    environment: config.environment,
  };
}
