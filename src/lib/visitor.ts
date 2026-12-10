import { cookies } from "next/headers";
import type { NextRequest } from "next/server";

// Who is asking. Until sign-in arrives, a person is the anonymous id that
// src/proxy.ts puts in the `visitor` cookie on their first page view. This is
// the only place that reads it: analytics, memories and settings all ask here.
//
// Request-time: call it in a Server Function, or a page part inside a
// Suspense boundary. A route handler passes its request, which also lets its
// tests call it directly. The browser sends the cookie to /api/* too; a
// request without it (curl, a script) is nobody, and gets undefined.

export const VISITOR_COOKIE = "visitor";

// The proxy writes a UUID. Anything else came from somewhere else, so it is
// not trusted as an identity.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function visitorId(
  request?: NextRequest,
): Promise<string | undefined> {
  const jar = request ? request.cookies : await cookies();
  const value = jar.get(VISITOR_COOKIE)?.value;
  return value && UUID.test(value) ? value : undefined;
}
