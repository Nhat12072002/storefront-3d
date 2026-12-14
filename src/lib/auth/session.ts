import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { cookies, headers } from "next/headers";

import { COOKIE_MAX_AGE, COOKIE_NAMES, baseCookieOptions } from "@/lib/cookies";
import { db } from "@/lib/db";
import type { StaffAccess } from "@/types/access";
import type { SessionUser } from "@/types/account";

import { SESSION_USER_SELECT, STAFF_ACCESS_SELECT, isSessionUsable, toSessionUser, toStaffAccess } from "./session-user";
import { generateToken, hashToken, isWellFormedToken } from "./tokens";

/**
 * Database-backed sessions.
 *
 * The cookie holds 32 random bytes (base64url); the Session row holds only their SHA-256 hash, so a copy of
 * the database cannot be replayed as cookies. A session lives 30 days and slides forward while it is used.
 * Nothing about the account's role or access is ever put in the cookie: every read below looks the
 * account up, so revoking access is a database write that the next read sees.
 *
 * One select and one validity rule (./session-user.ts) serve every read, the proxy's included: a session
 * counts while it is unexpired and its account is not disabled.
 *
 * Sliding renewal. Next.js only lets Server Actions and Route Handlers write cookies, so that is the only
 * place where a session can be extended: extending the row during a render would not help, because the
 * browser would still drop the cookie on its original date. The request reads therefore renew the row and
 * re-issue the cookie together, at most once per day per session, whenever an action or a handler checks
 * the session (every one of them does). Rendering never writes. A visitor who only reads pages for 30 days
 * without triggering a single action is asked to sign in again.
 *
 * Dead rows are deleted opportunistically: every sign-in prunes the expired ones, and an action or handler
 * that meets an expired or disabled one deletes it together with its cookie.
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

/**
 * Cache tag carried by the render-time session reads of one user. Expire it (`updateTag` in a Server Action)
 * after changing that user's name, email, role, status or sessions so every screen shows the new state at
 * once. The tag holds only the opaque user id: tags are stored in plain text.
 */
export function sessionUserTag(userId: string): string {
  return `session-user:${userId}`;
}

/**
 * Cache tag carried by the staff snapshot of every member of one role. Expire it after saving or deleting
 * the role, so its members' screens drop what it no longer grants. Like `sessionUserTag`, ids only: a role
 * name or a permission never goes into a tag.
 */
export function staffRoleTag(roleId: string): string {
  return `staff-role:${roleId}`;
}

/** A signed-in account as the render and the admin see it. */
export interface RenderSession {
  user: SessionUser;
  /** Holds a staff role. Enough for the store's Admin link; the admin itself reads `StaffAccess`. */
  isStaff: boolean;
}

/** A signed-in account with its staff access: null for a customer. */
export interface SessionSnapshot {
  user: SessionUser;
  access: StaffAccess | null;
}

function findSession(token: string) {
  return db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    select: {
      id: true,
      expiresAt: true,
      lastSeenAt: true,
      user: { select: { ...SESSION_USER_SELECT, ...STAFF_ACCESS_SELECT } },
    },
  });
}

type SessionRow = NonNullable<Awaited<ReturnType<typeof findSession>>>;
type SessionAccount = SessionRow["user"];

function toSnapshot(account: SessionAccount): SessionSnapshot {
  return { user: toSessionUser(account), access: toStaffAccess(account) };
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

/*
 * The render reads. Both are `"use cache: private"`: the lookup may read the cookie itself, one result is
 * shared by every component of a request, and production never stores it on the server between requests.
 * They must stay free of side effects, because their body does not run on a cache hit.
 *
 * Each read tags itself with the user before it checks the session, so a read that answers "signed out"
 * for a disabled account is still expired by the action that changes that account.
 */

/**
 * The store's session read: who is signed in, and whether they hold a staff role. The "minutes" profile
 * keeps it in the browser for five minutes, the minimum for the signed-in shell to be prefetched.
 */
export async function readSessionForRender(): Promise<RenderSession | null> {
  "use cache: private";
  cacheLife("minutes");

  const token = readSessionToken(await cookies());
  if (!token) return null;

  const session = await findSession(token);
  if (!session) return null;

  cacheTag(sessionUserTag(session.user.id));
  if (!isSessionUsable(session, Date.now())) return null;
  return { user: toSessionUser(session.user), isStaff: session.user.staffMembership !== null };
}

/** The signed-in user for a Server Component render (`getCurrentUser`). */
export async function readSessionUserForRender(): Promise<SessionUser | null> {
  return (await readSessionForRender())?.user ?? null;
}

/**
 * The admin's session read: the account with its staff access. The "seconds" profile keeps it out of
 * prerenders and out of the per-session App Shell, so UI that depends on a permission is never served as
 * a cached loading state, and a browser reuses it for 30 seconds at most. It also carries the role's tag,
 * which a role save expires.
 */
export async function readStaffSnapshotForRender(): Promise<SessionSnapshot | null> {
  "use cache: private";
  cacheLife("seconds");

  const token = readSessionToken(await cookies());
  if (!token) return null;

  const session = await findSession(token);
  if (!session) return null;

  const roleId = session.user.staffMembership?.staffRole.id;
  cacheTag(sessionUserTag(session.user.id), ...(roleId ? [staffRoleTag(roleId)] : []));
  if (!isSessionUsable(session, Date.now())) return null;
  return toSnapshot(session.user);
}

/**
 * The authoritative read behind both request reads, for Server Actions and Route Handlers: one database
 * lookup per call, never cached, so a revoked, expired or disabled session is rejected immediately. It also
 * does the housekeeping that needs a writable cookie: sliding renewal, and removal of a dead session
 * together with its cookie.
 */
async function readSessionForRequest(): Promise<SessionAccount | null> {
  const cookieStore = await cookies();
  if (cookieStore.get(COOKIE_NAMES.session) === undefined) return null;

  const token = readSessionToken(cookieStore);
  const session = token ? await findSession(token) : null;
  const now = Date.now();

  if (!token || !session || !isSessionUsable(session, now)) {
    if (session) await db.session.deleteMany({ where: { id: session.id } });
    tryWriteCookie(() => clearSessionCookie(cookieStore));
    return null;
  }

  if (now - session.lastSeenAt.getTime() >= SESSION_RENEWAL_INTERVAL_MS) {
    await renewSession(cookieStore, { sessionId: session.id, token, now });
  }
  return session.user;
}

/** The signed-in user for a Server Action or Route Handler (`getCurrentUser`). */
export async function readSessionUserForRequest(): Promise<SessionUser | null> {
  const account = await readSessionForRequest();
  return account ? toSessionUser(account) : null;
}

/** The signed-in account with its staff access, for the access checks of actions and handlers. */
export async function readStaffSnapshotForRequest(): Promise<SessionSnapshot | null> {
  const account = await readSessionForRequest();
  return account ? toSnapshot(account) : null;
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

/** What the caller checked: the account must still be so when its session is stored (see createSession). */
export interface SessionGuard {
  /** The password hash the typed password was checked against, the one just stored, or the one read. */
  passwordHash: string;
  /** A sign-in with that password: the checking write records it as the account's last sign-in. */
  isSignIn: boolean;
}

/**
 * Start a session for `userId` and set the cookie, and return true. Call only from a Server Action or
 * Route Handler. The session that the browser already had, if any, is deleted so a sign-in always rotates
 * the token, and every expired session in the table is pruned on the way.
 *
 * With `guard`, the session is stored only while the account is enabled and still has
 * `guard.passwordHash`: one write checks that, in the transaction that stores the session, and records
 * the sign-in time for a sign-in (any other guarded session only touches `updatedAt`: the write is what
 * makes PostgreSQL wait for an access write holding the row). Checking a password takes a few hundred
 * milliseconds of bcrypt, and an admin's password reset or disable (src/server/admin/access/users-write.ts)
 * may commit meanwhile: the write then finds the account changed, and nothing is stored and no cookie
 * set: false. A session stored before the admin's write is one that write ends.
 */
export async function createSession(userId: string, guard?: SessionGuard): Promise<boolean> {
  const [cookieStore, requestHeaders] = await Promise.all([cookies(), headers()]);
  const previousToken = readSessionToken(cookieStore);
  const token = generateToken();
  const now = Date.now();

  const isStored = await db.$transaction(async (tx) => {
    if (guard) {
      const { count } = await tx.user.updateMany({
        where: { id: userId, passwordHash: guard.passwordHash, disabledAt: null },
        data: guard.isSignIn ? { lastLoginAt: new Date(now) } : { updatedAt: new Date(now) },
      });
      if (count !== 1) return false;
    }
    await tx.session.deleteMany({
      where: {
        OR: [
          { expiresAt: { lte: new Date(now) } },
          ...(previousToken ? [{ tokenHash: hashToken(previousToken) }] : []),
        ],
      },
    });
    await tx.session.create({
      data: {
        tokenHash: hashToken(token),
        userId,
        expiresAt: new Date(now + SESSION_LIFETIME_MS),
        lastSeenAt: new Date(now),
        userAgent: requestHeaders.get("user-agent")?.slice(0, USER_AGENT_MAX_LENGTH) ?? null,
      },
    });
    return true;
  });
  if (!isStored) return false;

  setSessionCookie(cookieStore, token);
  return true;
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
 * Route Handler. True when this browser's session was one of them: false when it had already ended.
 */
export async function destroyAllSessions(userId: string): Promise<boolean> {
  const cookieStore = await cookies();
  const token = readSessionToken(cookieStore);
  const browserSession = token
    ? await db.session.findUnique({ where: { tokenHash: hashToken(token) }, select: { userId: true } })
    : null;

  await db.session.deleteMany({ where: { userId } });
  const wasThisBrowsers = browserSession?.userId === userId;
  if (wasThisBrowsers) clearSessionCookie(cookieStore);
  return wasThisBrowsers;
}
