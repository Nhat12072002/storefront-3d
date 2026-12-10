import { NextResponse, type NextRequest } from "next/server";

import { PUBLIC_ACCOUNT_PATHS, routes } from "@/config/routes";
import { Role } from "@/generated/prisma/enums";
import { readProxySession } from "@/lib/auth/proxy-session";
import { COOKIE_NAMES } from "@/lib/cookies";

/**
 * Gate for the account and the admin, run before any page renders.
 *
 * - A visitor without a session cookie is sent to sign in (and back afterwards).
 * - On admin pages the session behind the cookie is looked up once: a dead session is sent to sign in,
 *   and a signed-in customer gets the store's not-found page with a real 404 status. The pages cannot
 *   do that themselves: their session check streams inside `<Suspense>`, after the shell has already
 *   gone out with a 200 (see "Status codes" in node_modules/next/dist/docs/app/api-reference/
 *   file-conventions/loading.md, which recommends this check in Proxy).
 * - The lookup is one read on a unique index, and only admin pages pay for it. Proxy cannot tell a
 *   prefetch or a client navigation from a page load (Next.js strips the Flight headers before Proxy
 *   runs), so an administrator's prefetched admin links each cost one such read too.
 *
 * This is not the protection. Every page, action and route handler still checks the session itself
 * (`requireUser`, `requireAdmin`), so when the database cannot be asked here the request goes through
 * and the page answers for itself. Account pages only check the cookie's presence: they have no status
 * to fix and a dead cookie is redirected by the page.
 *
 * Only page loads are gated. Server Actions are POST requests to the page's URL; redirecting one would
 * replay the POST against the sign-in page, so they go through and answer for themselves.
 */

const PUBLIC_PATHS: ReadonlySet<string> = new Set(PUBLIC_ACCOUNT_PATHS);
const NAVIGATION_METHODS: ReadonlySet<string> = new Set(["GET", "HEAD"]);
const TRAILING_SLASHES = /\/+$/;

/**
 * A path no route matches, so a rewrite to it renders the root not-found page with a 404. Folders that
 * start with an underscore are private in the app directory, so no page can ever claim it.
 */
const NOT_FOUND_PATH = "/_proxy/not-found";

function normalizePath(pathname: string): string {
  return pathname.replace(TRAILING_SLASHES, "") || "/";
}

function isAdminPath(pathname: string): boolean {
  const adminRoot = routes.admin();
  return pathname === adminRoot || pathname.startsWith(`${adminRoot}/`);
}

function redirectToSignIn(request: NextRequest): NextResponse {
  const { pathname, search } = request.nextUrl;
  return NextResponse.redirect(new URL(routes.signIn(`${pathname}${search}`), request.url));
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const pathname = normalizePath(request.nextUrl.pathname);
  if (!NAVIGATION_METHODS.has(request.method) || PUBLIC_PATHS.has(pathname)) return NextResponse.next();

  const token = request.cookies.get(COOKIE_NAMES.session)?.value;
  if (token === undefined) return redirectToSignIn(request);
  if (!isAdminPath(pathname)) return NextResponse.next();

  const session = await readProxySession(token);
  if (session.kind === "signed-out") return redirectToSignIn(request);
  if (session.kind === "signed-in" && session.role !== Role.ADMIN) {
    return NextResponse.rewrite(new URL(NOT_FOUND_PATH, request.url), { status: 404 });
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/account/:path*", "/admin/:path*"],
};
