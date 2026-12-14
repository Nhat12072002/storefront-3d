import "server-only";

import { db } from "@/lib/db";
import type { StaffAccess } from "@/types/access";

import { STAFF_ACCESS_SELECT, isSessionUsable, toStaffAccess } from "./session-user";
import { hashToken, isWellFormedToken } from "./tokens";

/**
 * Session check for src/proxy.ts, which runs before a page starts streaming and so is the only place
 * that can still answer with a real status code (see "Status codes" in
 * node_modules/next/dist/docs/app/api-reference/file-conventions/loading.md).
 *
 * It is one indexed read and nothing else: no renewal, no cookie writes, no deletes. Those stay with
 * the request reads in ./session.ts, which every action and handler still runs. It applies the same
 * validity rule as every other read (`isSessionUsable`), so the proxy never sends to sign-in someone
 * whom the sign-in page would send straight back.
 */

/** What the proxy learned about a session cookie. */
export type ProxySession =
  /** `access` is null for a customer. Server-only: the proxy decides with it and passes none of it on. */
  | { kind: "signed-in"; access: StaffAccess | null }
  /** No usable session behind the cookie: malformed, unknown, revoked, expired, or a disabled account. */
  | { kind: "signed-out" }
  /** The database could not be asked. The proxy steps aside and lets the page answer for itself. */
  | { kind: "unknown" };

export async function readProxySession(token: string): Promise<ProxySession> {
  if (!isWellFormedToken(token)) return { kind: "signed-out" };
  try {
    const session = await db.session.findUnique({
      where: { tokenHash: hashToken(token) },
      select: { expiresAt: true, user: { select: STAFF_ACCESS_SELECT } },
    });
    if (!session || !isSessionUsable(session, Date.now())) return { kind: "signed-out" };
    return { kind: "signed-in", access: toStaffAccess(session.user) };
  } catch (error) {
    console.error("[proxy] session lookup failed", error);
    return { kind: "unknown" };
  }
}
