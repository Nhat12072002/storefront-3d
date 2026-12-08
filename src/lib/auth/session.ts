import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { cookies, headers } from "next/headers";

import { COOKIE_MAX_AGE, COOKIE_NAMES, baseCookieOptions } from "@/lib/cookies";
import { db } from "@/lib/db";
import type { SessionUser } from "@/types/account";

import { generateToken, hashToken, isWellFormedToken } from "./tokens";

/**
 * Database-backed sessions.
 *
 * The cookie holds 32 random bytes (base64url); the Session row holds only their SHA-256 hash, so a copy of
 * the database cannot be replayed as cookies. A session lives 30 days and slides forward while it is used.
 *
 * Sliding renewal. Next.js only lets Server Actions and Route Handlers write cookies, so that is the only
 * place where a session can be extended: extending the row during a render would not help, because the
 * browser would still drop the cookie on its original date. `readSessionUserForRequest` therefore renews
 * the row and re-issues the cookie together, at most once per day per session, whenever an action or a
 * handler checks the session (every one of them does). Rendering never writes. A visitor who only reads
 * pages for 30 days without triggering a single action is asked to sign in again.
 *
 * Expired rows are deleted opportunistically: every sign-in prunes all of them, and an action or handler
 * that meets one deletes it together with its cookie.
 */

type CookieStore = Awaited<ReturnType<typeof cookies>>;

const MILLISECONDS_PER_SECOND = 1000;
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * MILLISECONDS_PER_SECOND;

/** Server-side lifetime, derived from the cookie lifetime so both ends expire together. */
const SESSION_LIFETIME_MS = COOKIE_MAX_AGE.session * MILLISECONDS_PER_SECOND;

/** Minimum time between two renewals of one session; bounds the writes caused by sliding expiry. */
const SESSION_RENEWAL_INTERVAL_MS = MILLISECONDS_PER_DAY;

/** User agents are attacker-controlled and unbounded; only a prefix is kept as a hint about the device. */
const USER_AGENT_MAX_LENGTH = 255;

const SESSION_USER_SELECT = { id: true, email: true, firstName: true, lastName: true, role: true } as const;

/**
 * Cache tag carried by the render-time session read of one user. Expire it (`updateTag` in a Server Action)
 * after changing that user's name, email, role or sessions so every screen shows the new state at once.
 * The tag holds only the opaque user id: tags are stored in plain text.
 */
export function sessionUserTag(userId: string): string {
  return `session-user:${userId}`;
}

function findSession(token: string) {
  return db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    select: { id: true, expiresAt: true, lastSeenAt: true, user: { select: SESSION_USER_SELECT } },
  });
}

/** The token in this browser's session cookie, or `null` when there is none or it has the wrong shape. */
function readSessionToken(cookieStore: CookieStore): string | null {
  const value = cookieStore.get(COOKIE_NAMES.session)?.value;
  return isWellFormedToken(value) ? value : null;
}

/**
 * Next.js accepts cookie writes only while a Server Action or Route Handler builds its response and throws
 * in every other phase (rendering, `after()` callbacks). Session maintenance is best-effort, so the caller
 * gets `false` and leaves the cookie alone instead of failing the request.
 */
function tryWriteCookie(write: () => void): boolean {
  try {
    write();
    return true;
  } catch {
    return false;
  }
}

function setSessionCookie(cookieStore: CookieStore, token: string): void {
  cookieStore.set(COOKIE_NAMES.session, token, baseCookieOptions(COOKIE_MAX_AGE.session));
}

/** Overwrites the cookie with an expired one that has the same attributes, which removes it reliably. */
function clearSessionCookie(cookieStore: CookieStore): void {
  cookieStore.set(COOKIE_NAMES.session, "", { ...baseCookieOptions(0), expires: new Date(0) });
}

/**
 * Session read for Server Components.
 *
 * `"use cache: private"` lets the lookup read the cookie itself, shares one result between all components of
 * a request, lets the result join per-session prefetches and never stores it on the server between
 * production requests. The "minutes" profile keeps it in the browser for five minutes, the minimum for the
 * signed-in shell to be prefetched. This function must stay free of side effects: its body does not run on
 * a cache hit.
 */
export async function readSessionUserForRender(): Promise<SessionUser | null> {
  "use cache: private";
  cacheLife("minutes");

  const token = readSessionToken(await cookies());
  if (!token) return null;

  const session = await findSession(token);
  if (!session || session.expiresAt.getTime() <= Date.now()) return null;

  cacheTag(sessionUserTag(session.user.id));
  return session.user;
}

/**
 * Authoritative session read for Server Actions and Route Handlers: one database lookup per call, never
 * cached, so a revoked or expired session is rejected immediately. It also does the housekeeping that needs
 * a writable cookie: sliding renewal, and removal of a dead session together with its cookie.
 */
export async function readSessionUserForRequest(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  if (cookieStore.get(COOKIE_NAMES.session) === undefined) return null;

  const token = readSessionToken(cookieStore);
  const session = token ? await findSession(token) : null;
  const now = Date.now();

  if (!token || !session || session.expiresAt.getTime() <= now) {
    if (session) await db.session.deleteMany({ where: { id: session.id } });
    tryWriteCookie(() => clearSessionCookie(cookieStore));
    return null;
  }

  if (now - session.lastSeenAt.getTime() >= SESSION_RENEWAL_INTERVAL_MS) {
    await renewSession(cookieStore, { sessionId: session.id, token, now });
  }
  return session.user;
}

interface SessionRenewal {
  sessionId: string;
  token: string;
  now: number;
}

async function renewSession(cookieStore: CookieStore, renewal: SessionRenewal): Promise<void> {
  // The cookie goes first: when it cannot be written, a longer database lifetime would be pointless.
  const isCookieRenewed = tryWriteCookie(() => setSessionCookie(cookieStore, renewal.token));
  if (!isCookieRenewed) return;

  await db.session.updateMany({
    where: { id: renewal.sessionId },
    data: { expiresAt: new Date(renewal.now + SESSION_LIFETIME_MS), lastSeenAt: new Date(renewal.now) },
  });
}

/**
 * Start a session for `userId` and set the cookie. Call only from a Server Action or Route Handler.
 * The session that the browser already had, if any, is deleted so a sign-in always rotates the token, and
 * every expired session in the table is pruned on the way.
 */
export async function createSession(userId: string): Promise<void> {
  const [cookieStore, requestHeaders] = await Promise.all([cookies(), headers()]);
  const previousToken = readSessionToken(cookieStore);
  const token = generateToken();
  const now = Date.now();

  await db.$transaction([
    db.session.deleteMany({
      where: {
        OR: [
          { expiresAt: { lte: new Date(now) } },
          ...(previousToken ? [{ tokenHash: hashToken(previousToken) }] : []),
        ],
      },
    }),
    db.session.create({
      data: {
        tokenHash: hashToken(token),
        userId,
        expiresAt: new Date(now + SESSION_LIFETIME_MS),
        lastSeenAt: new Date(now),
        userAgent: requestHeaders.get("user-agent")?.slice(0, USER_AGENT_MAX_LENGTH) ?? null,
      },
    }),
  ]);

  setSessionCookie(cookieStore, token);
}

/** End the session of this browser: delete its row and its cookie. Call only from a Server Action or Route Handler. */
export async function destroySession(): Promise<void> {
  const cookieStore = await cookies();
  const token = readSessionToken(cookieStore);
  if (token) {
    await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  }
  clearSessionCookie(cookieStore);
}

/**
 * End every session of `userId` on every device ("sign out everywhere", password reset, account deletion).
 * This browser's cookie is cleared as well when it belonged to that user, because src/proxy.ts treats any
 * session cookie as signed in and would otherwise keep sending the visitor to pages that reject the dead
 * token. A cookie of another user (a shared computer) is left alone. Call only from a Server Action or
 * Route Handler.
 */
export async function destroyAllSessions(userId: string): Promise<void> {
  const cookieStore = await cookies();
  const token = readSessionToken(cookieStore);
  const browserSession = token
    ? await db.session.findUnique({ where: { tokenHash: hashToken(token) }, select: { userId: true } })
    : null;

  await db.session.deleteMany({ where: { userId } });
  if (browserSession?.userId === userId) clearSessionCookie(cookieStore);
}
