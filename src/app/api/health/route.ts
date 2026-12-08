import { connection } from "next/server";

import { getHealth } from "@/lib/health";

// GET /api/health: says whether the app and its database are up, and which
// commit is deployed. 200 when the database answers `select 1`, 503 when it
// doesn't, so an uptime monitor sees an outage. The check lives in
// src/lib/health.ts, shared with the /health page; it makes no other database
// or network call, and never says why the database failed (that stays in logs).
export async function GET(): Promise<Response> {
  // Cache Components would prerender this at build time; wait for a real request.
  await connection();

  const { body, httpStatus } = await getHealth();
  return Response.json(body, {
    status: httpStatus,
    headers: { "Cache-Control": "no-store" },
  });
}
