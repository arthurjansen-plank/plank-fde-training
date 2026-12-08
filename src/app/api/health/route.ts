import { connection } from "next/server";

import { config } from "@/lib/config";
import { checkDatabase } from "@/lib/db";

type HealthResponse = {
  status: "ok" | "error";
  commit: string;
  database: "ok" | "unreachable";
};

// GET /api/health: says whether the app and its database are up, and which
// commit is deployed. 200 when the database answers `select 1`, 503 when it
// doesn't, so an uptime monitor sees an outage. It makes no other database or
// network call, and never says why the database failed (that stays in logs).
export async function GET(): Promise<Response> {
  // Cache Components would prerender this at build time; wait for a real request.
  await connection();

  const databaseUp = await checkDatabase();
  const body: HealthResponse = {
    status: databaseUp ? "ok" : "error",
    commit: config.deployment.commit,
    database: databaseUp ? "ok" : "unreachable",
  };

  return Response.json(body, {
    status: databaseUp ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
