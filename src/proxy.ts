import { NextResponse, type NextRequest } from "next/server";

import { decideAdminRequest, isAdminPath, requestPathOf } from "@/components/admin/shell/admin-sections";
import { PUBLIC_ACCOUNT_PATHS, routes } from "@/config/routes";
import { readProxySession } from "@/lib/auth/proxy-session";
import { COOKIE_NAMES } from "@/lib/cookies";

/**
 * Gate for the account and the admin, run before any page renders, and the cache marking of the pages
 * that hold a signed-in customer's data.
 *
 * - A visitor without a session cookie is sent to sign in (and back afterwards).
 * - On admin pages the session behind the cookie is looked up once, with the account's staff access: a
 *   dead session or a disabled account is sent to sign in; a customer, or staff whose role does not open
 *   the path, gets the store's not-found page with a real 404 status, so a lower role cannot map what
 *   exists; staff whose password was set by someone else are sent to choose a new one first. The path
 *   rules are the navigation's (admin-sections.ts), and a path outside every rule is for Owners only.
 *   The pages cannot do that themselves: their session check streams inside `<Suspense>`, after the
 *   shell has already gone out with a 200 (see "Status codes" in node_modules/next/dist/docs/app/
 *   api-reference/file-conventions/loading.md, which recommends this check in Proxy).
 * - The lookup is one read on a unique index, and only admin pages pay for it. Proxy cannot tell a
 *   prefetch or a client navigation from a page load (Next.js strips the Flight headers before Proxy
 *   runs), so a staff member's prefetched admin links each cost one such read too.
 *
 * This is not the protection. Every page, action and route handler still checks the session and the
 * access itself (`requireUser`, `requireStaff`, `requirePermission`, `authorize`), so when the database
 * cannot be asked here the request goes through and the page answers for itself. Account pages only
 * check the cookie's presence: they have no status to fix and a dead cookie is redirected by the page.
 * /api/admin is outside the matcher: its handlers answer their own 404 (`authorizeRequest`).
 *
 * Every check reads the path as the router serves it, percent-decoded once (`requestPathOf`): Next.js
 * runs Proxy for /%61dmin/users and then serves /admin/users, so judging the raw path would let it
 * through as a page outside the admin. A path that does not decode gets the not-found page.
 *
 * Only page loads are gated. Server Actions are POST requests to the page's URL; redirecting one would
 * replay the POST against the sign-in page, so they go through and answer for themselves.
 *
 * A page load that goes through to a page behind a session is marked `Cache-Control: private, no-store`,
 * and so is a load of the cart, the wishlist, the contact form or checkout that carries a session
 * cookie (those pages are open to guests, so they are never gated), and every load of the order
 * confirmation. They hold one person's orders, addresses, lists, name or customers, yet their static
 * shell is served as cacheable, and a browser shows a stored document again on Back without asking
 * the server: after signing out on a shared computer, Back would bring the account back. `no-store`
 * keeps the page out of the browser's HTTP cache. A copy restored from the back/forward cache is
 * reloaded on the client (ReloadOnRestore).
 */

const PUBLIC_PATHS: ReadonlySet<string> = new Set(PUBLIC_ACCOUNT_PATHS);
const NAVIGATION_METHODS: ReadonlySet<string> = new Set(["GET", "HEAD"]);

/**
 * A path no route matches, so a rewrite to it renders the root not-found page with a 404. Folders that
 * start with an underscore are private in the app directory, so no page can ever claim it.
 */
const NOT_FOUND_PATH = "/_proxy/not-found";

/** For the pages behind a session: never stored by the browser or a shared cache. */
const PRIVATE_CACHE_CONTROL = "private, no-store";

/**
 * Open to guests, but a signed-in customer's cart, wishlist, saved addresses and orders show there,
 * and the contact form opens with their name and email.
 */
const PERSONAL_STORE_PATHS: ReadonlySet<string> = new Set([
  routes.cart(),
  routes.wishlist(),
  routes.checkout(),
  routes.contact(),
]);

/** The order confirmation shows a name, an email and an address to whoever may open it, guests included. */
const ORDER_CONFIRMATION_PATH = `${routes.checkout()}/success`;

function isPersonalStorePath(pathname: string): boolean {
  const checkoutRoot = routes.checkout();
  return PERSONAL_STORE_PATHS.has(pathname) || pathname.startsWith(`${checkoutRoot}/`);
}

/**
 * Lets the request through to a page that holds one person's data, which no cache may keep. Not in
 * development: Next copies these headers into the request too, and there a request `Cache-Control`
 * of `no-cache` (a hard reload) is what skips the server caches; dev sends no-store on every page.
 */
function throughPrivately(): NextResponse {
  const response = NextResponse.next();
  if (process.env.NODE_ENV !== "development") response.headers.set("Cache-Control", PRIVATE_CACHE_CONTROL);
  return response;
}

function redirectToSignIn(request: NextRequest): NextResponse {
  const { pathname, search } = request.nextUrl;
  return NextResponse.redirect(new URL(routes.signIn(`${pathname}${search}`), request.url));
}

function notFound(request: NextRequest): NextResponse {
  return NextResponse.rewrite(new URL(NOT_FOUND_PATH, request.url), { status: 404 });
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  if (!NAVIGATION_METHODS.has(request.method)) return NextResponse.next();
  const pathname = requestPathOf(request.nextUrl.pathname);
  if (pathname === null) return notFound(request);

  const token = request.cookies.get(COOKIE_NAMES.session)?.value;
  if (isPersonalStorePath(pathname)) {
    const isPersonal = token !== undefined || pathname === ORDER_CONFIRMATION_PATH;
    return isPersonal ? throughPrivately() : NextResponse.next();
  }
  if (PUBLIC_PATHS.has(pathname)) return NextResponse.next();
  if (token === undefined) return redirectToSignIn(request);
  if (!isAdminPath(pathname)) return throughPrivately();

  const session = await readProxySession(token);
  if (session.kind === "signed-out") return redirectToSignIn(request);
  if (session.kind === "signed-in") {
    const decision = decideAdminRequest(pathname, session.access);
    if (decision === "not-found") return notFound(request);
    if (decision === "change-password") {
      return NextResponse.redirect(new URL(routes.accountPasswordRequired(), request.url));
    }
  }
  // Allowed, or "unknown" (the database could not be asked): the page and its guards decide.
  return throughPrivately();
}

export const config = {
  matcher: ["/account/:path*", "/admin/:path*", "/cart", "/wishlist", "/contact", "/checkout/:path*"],
};
