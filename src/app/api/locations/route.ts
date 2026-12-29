// Generated from content/entities/location.json by npm run generate. Do not edit.
import type { NextRequest } from "next/server";

import { refuseAdmin } from "@/lib/admin";
import { createLocation, listLocations } from "@/lib/entities/location";

import {
  type ErrorResponse,
  PostRequest,
  type LocationResponse,
  type LocationsResponse,
} from "./types";

// /api/locations: list them, or create one.

function badRequest(issues: ErrorResponse["issues"]): Response {
  const body: ErrorResponse = { error: "Invalid request", issues };
  return Response.json(body, { status: 400 });
}

export async function GET(): Promise<Response> {
  const body: LocationsResponse = { locations: await listLocations() };
  return Response.json(body, {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: NextRequest): Promise<Response> {
  const refused = await refuseAdmin(
    request.headers.get("x-admin-password") ?? "",
  );
  if (refused) {
    const body: ErrorResponse = {
      error: "Forbidden",
      issues: [{ code: "custom", message: refused, path: [] }],
    };
    return Response.json(body, { status: 403 });
  }

  const json: unknown = await request.json().catch(() => null);
  const parsed = PostRequest.safeParse(json);
  if (!parsed.success) return badRequest(parsed.error.issues);

  const body: LocationResponse = {
    location: await createLocation(parsed.data),
  };
  return Response.json(body, { status: 201 });
}
