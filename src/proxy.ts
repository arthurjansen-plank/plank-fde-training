import { type NextRequest, NextResponse } from "next/server";

// Runs before each matching request (Next.js 16 calls this file proxy; it
// used to be middleware). It gives every visitor an anonymous id in the
// `visitor` cookie, so analytics can link one person's steps through the
// intake funnel without knowing who they are. Kept self-contained: proxy
// may run apart from the app, so it imports nothing from src/.

export const VISITOR_COOKIE = "visitor";
const ONE_YEAR = 60 * 60 * 24 * 365;

// The employee areas. The proxy only checks that a session cookie or a bearer
// is there; whether it is good is requireUser's job, where the data is read.
const SESSION_COOKIE = "workbot_session";
const GUARDED = ["/admin", "/requests", "/dashboards", "/voice"];

function needsSignIn(request: NextRequest) {
  const { pathname } = request.nextUrl;
  return (
    GUARDED.some(
      (area) => pathname === area || pathname.startsWith(`${area}/`),
    ) &&
    !request.cookies.has(SESSION_COOKIE) &&
    !/^Bearer +\S+$/i.test(request.headers.get("authorization") ?? "")
  );
}

function signInRedirect(request: NextRequest) {
  const url = new URL("/sign-in", request.url);
  const { pathname, search } = request.nextUrl;
  url.searchParams.set("next", `${pathname}${search}`);
  return NextResponse.redirect(url);
}

export function proxy(request: NextRequest) {
  const redirect = needsSignIn(request) ? signInRedirect(request) : null;
  if (request.cookies.has(VISITOR_COOKIE)) {
    return redirect ?? NextResponse.next();
  }

  const visitor = crypto.randomUUID();
  // Set it on the request too, so this very request (a page or a Server
  // Action) already sees it, not only the next one.
  request.cookies.set(VISITOR_COOKIE, visitor);
  const response =
    redirect ?? NextResponse.next({ request: { headers: request.headers } });
  response.cookies.set({
    name: VISITOR_COOKIE,
    value: visitor,
    path: "/",
    maxAge: ONE_YEAR,
    httpOnly: true, // page scripts can't read it
    sameSite: "lax",
    secure: request.nextUrl.protocol === "https:",
  });
  return response;
}

// Skip API routes, Next.js's own files, and the icons: they are not visits.
export const config = {
  matcher: ["/((?!api|_next|favicon\\.ico|icon\\.svg|robots\\.txt).*)"],
};
