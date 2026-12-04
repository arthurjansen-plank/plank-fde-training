import { connection } from "next/server";

import { config } from "@/lib/config";

type HealthResponse = {
  status: "ok";
  commit: string;
};

// GET /api/health: says the app is up and which commit is deployed.
// No database or network calls here, so it stays fast and only fails if the app is down.
export async function GET(): Promise<Response> {
  // Cache Components would prerender this at build time; wait for a real request.
  await connection();

  const body: HealthResponse = {
    status: "ok",
    commit: config.deployment.commit,
  };

  return Response.json(body, {
    headers: { "Cache-Control": "no-store" },
  });
}
