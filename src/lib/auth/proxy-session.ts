import "server-only";

import type { Role } from "@/generated/prisma/enums";
import { db } from "@/lib/db";

import { hashToken, isWellFormedToken } from "./tokens";

/**
 * Session check for src/proxy.ts, which runs before a page starts streaming and so is the only place
 * that can still answer with a real status code (see "Status codes" in
 * node_modules/next/dist/docs/app/api-reference/file-conventions/loading.md).
 *
 * It is one indexed read and nothing else: no renewal, no cookie writes, no deletes. Those stay with
 * `readSessionUserForRequest` in ./session.ts, which every page, action and handler still runs.
 */

/** What the proxy learned about a session cookie. */
export type ProxySession =
  | { kind: "signed-in"; role: Role }
  /** No session behind the cookie: malformed, unknown, revoked or expired. */
  | { kind: "signed-out" }
  /** The database could not be asked. The proxy steps aside and lets the page answer for itself. */
  | { kind: "unknown" };

export async function readProxySession(token: string): Promise<ProxySession> {
  if (!isWellFormedToken(token)) return { kind: "signed-out" };
  try {
    const session = await db.session.findUnique({
      where: { tokenHash: hashToken(token) },
      select: { expiresAt: true, user: { select: { role: true } } },
    });
    if (!session || session.expiresAt.getTime() <= Date.now()) return { kind: "signed-out" };
    return { kind: "signed-in", role: session.user.role };
  } catch (error) {
    console.error("[proxy] session lookup failed", error);
    return { kind: "unknown" };
  }
}
