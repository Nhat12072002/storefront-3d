import "server-only";

/**
 * Authentication entry point (contract: docs/CONVENTIONS.md section 6).
 *
 * Application code uses `getCurrentUser`, `requireUser` and `requireAdmin` and never reads the session
 * cookie itself. `createSession`, `destroySession`, `hashPassword` and `verifyPassword` exist for the auth
 * and account actions and services.
 *
 * How `getCurrentUser` is memoised
 * --------------------------------
 * Rendering and mutating need opposite things, so there are two read paths (both in ./session.ts):
 *
 * 1. During a Server Component render the lookup is a `"use cache: private"` function, as the bundled guide
 *    node_modules/next/dist/docs/app/guides/authentication-with-cache-components.md prescribes (step 1).
 *    Every component of the request shares one database read, the result can join per-session prefetches,
 *    and production never keeps it on the server between requests. The entry is tagged per user
 *    (`sessionUserTag`) and the auth and account actions expire that tag whenever a user or their sessions
 *    change.
 *
 * 2. In Server Actions and Route Handlers every call runs one uncached database lookup. These are the places
 *    where authorization decisions are made, so a revoked or expired session must fail at once, and this is
 *    the only place where sliding renewal can happen, because it needs a writable cookie. The bundled guide
 *    does the same: its actions re-read the session directly instead of going through the private cache
 *    (step 5).
 *
 * `isRenderPass()` picks the path with React `cache()`, which memoises inside a render pass and runs the
 * function on every call in Server Actions and Route Handlers ("Creating a Data Access Layer" in
 * node_modules/next/dist/docs/app/guides/authentication.md).
 *
 * The private cache is kept out of path 2 because the bundled reference
 * (docs/app/api-reference/directives/use-cache-private.md) says development keeps private entries in memory,
 * keyed by the request's cookies and headers, and serves the previous request's entry while a fresh one is
 * generated: a session deleted a moment earlier would still be accepted once.
 */
import { notFound, redirect } from "next/navigation";

import { routes } from "@/config/routes";
import { Role } from "@/generated/prisma/enums";
import type { SessionUser } from "@/types/account";

import { isRenderPass } from "./render-pass";
import { readSessionUserForRender, readSessionUserForRequest } from "./session";

export { hashPassword, verifyPassword } from "./password";
export { createSession, destroySession } from "./session";

/**
 * The signed-in user, or `null`. Request-time data: in a Server Component, await it inside `<Suspense>`.
 * Never redirects. Safe to call from Server Components, Server Actions and Route Handlers.
 */
export async function getCurrentUser(): Promise<SessionUser | null> {
  return isRenderPass() ? readSessionUserForRender() : readSessionUserForRequest();
}

/**
 * The signed-in user, or a redirect to the sign-in page that returns to `nextPath` afterwards.
 * The redirect always carries a return path (the account overview by default): src/proxy.ts relies on it
 * to tell a visitor who was sent here with a dead session cookie from one who opened the sign-in page.
 */
export async function requireUser(nextPath?: string): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect(routes.signIn(nextPath ?? routes.account()));
  return user;
}

/** The signed-in administrator. Signed out: redirect to sign-in. Signed in without the role: not found. */
export async function requireAdmin(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect(routes.signIn(routes.admin()));
  if (user.role !== Role.ADMIN) notFound();
  return user;
}
