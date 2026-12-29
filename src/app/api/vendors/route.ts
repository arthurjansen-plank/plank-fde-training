// Generated from content/entities/vendor.json by npm run generate. Do not edit.
import type { NextRequest } from "next/server";

import { refuseAdmin } from "@/lib/admin";
import { createVendor, listVendors } from "@/lib/entities/vendor";

import {
  type ErrorResponse,
  PostRequest,
  type VendorResponse,
  type VendorsResponse,
} from "./types";

// /api/vendors: list them, or create one.

function badRequest(issues: ErrorResponse["issues"]): Response {
  const body: ErrorResponse = { error: "Invalid request", issues };
  return Response.json(body, { status: 400 });
}

export async function GET(): Promise<Response> {
  const body: VendorsResponse = { vendors: await listVendors() };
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

  const body: VendorResponse = { vendor: await createVendor(parsed.data) };
  return Response.json(body, { status: 201 });
}
