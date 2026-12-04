import { connection } from "next/server";

import { config, type Environment } from "@/lib/config";

type HealthResponse = {
  status: "ok";
  service: string;
  environment: Environment;
  commit: string | null;
  timestamp: string;
};

// GET /api/health: says whether the app is up, for uptime monitors and deploy checks.
// No database or network calls here, so it stays fast and only fails if the app is down.
export async function GET(): Promise<Response> {
  // Cache Components would prerender this at build time; wait for a real request.
  await connection();

  const body: HealthResponse = {
    status: "ok",
    service: config.app.service,
    environment: config.environment,
    commit: config.deployment.commit,
    timestamp: new Date().toISOString(),
  };

  return Response.json(body, {
    headers: { "Cache-Control": "no-store" },
  });
}
