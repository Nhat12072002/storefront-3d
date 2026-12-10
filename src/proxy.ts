import { NextResponse, type NextRequest } from "next/server";

import { PUBLIC_ACCOUNT_PATHS, routes } from "@/config/routes";
import { COOKIE_NAMES } from "@/lib/cookies";

/**
 * Optimistic gate for the account and the admin: a visitor without a session cookie is sent to sign in
 * (and back afterwards) before any page renders. It only looks at the cookie's presence and never
 * touches the database, so it is not the protection: every page, action and route handler checks the
 * session itself (`requireUser`, `requireAdmin`). A dead cookie passes here and the page redirects.
 *
 * Only page loads are redirected. Server Actions are POST requests to the page's URL; redirecting one
 * would replay the POST against the sign-in page, so they go through and answer for themselves.
 */

const PUBLIC_PATHS: ReadonlySet<string> = new Set(PUBLIC_ACCOUNT_PATHS);
const NAVIGATION_METHODS: ReadonlySet<string> = new Set(["GET", "HEAD"]);
const TRAILING_SLASHES = /\/+$/;

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.has(pathname.replace(TRAILING_SLASHES, "") || "/");
}

export function proxy(request: NextRequest): NextResponse {
  const { pathname, search } = request.nextUrl;
  if (!NAVIGATION_METHODS.has(request.method) || isPublicPath(pathname)) return NextResponse.next();
  if (request.cookies.has(COOKIE_NAMES.session)) return NextResponse.next();
  return NextResponse.redirect(new URL(routes.signIn(`${pathname}${search}`), request.url));
}

export const config = {
  matcher: ["/account/:path*", "/admin/:path*"],
};
