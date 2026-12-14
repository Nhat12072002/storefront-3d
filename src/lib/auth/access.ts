import "server-only";

import { notFound, redirect } from "next/navigation";

import { routes } from "@/config/routes";
import { can } from "@/domain/access/can";
import { CHANGE_PASSWORD_FIRST_MESSAGE, forbiddenMessage } from "@/domain/access/messages";
import type { AccessRequirement, StaffSession } from "@/types/access";
import { fail, ok, type ActionResult } from "@/types/action";

import { isRenderPass } from "./render-pass";
import {
  readSessionForRender,
  readStaffSnapshotForRender,
  readStaffSnapshotForRequest,
  type SessionSnapshot,
} from "./session";

/**
 * The staff access checks (contract: docs/CONVENTIONS.md section 6). Every layer of the admin checks on
 * its own, each with the helper made for it:
 *
 * - Layouts, pages and render services: `requireStaff`, `requirePermission`. A refusal is `notFound()`,
 *   the same answer a customer gets, so a lower role cannot map what exists.
 * - Server Actions and write services: `authorize`, first. A refusal for staff is returned as FORBIDDEN
 *   with words that name the role and the missing ability, because a thrown error would read "Check your
 *   connection" in the dialog that sent it. Signed out and customer still redirect and 404, as before.
 * - Route handlers: `authorizeRequest`, and the handler answers its own bare 404.
 * - Widgets on a page others may also open (panels, counts, buttons, links): `getCurrentStaff` and `can`,
 *   and the widget hides itself. Never `requirePermission` there: its `notFound()` would replace the page.
 *
 * Reads follow `getCurrentUser` (./index.ts): during a render the private "seconds" snapshot, elsewhere
 * the uncached request read, so actions and handlers always decide on live rows. A staff member whose
 * password was set by someone else is kept out of the whole admin until they choose a new one.
 */

/** The signed-in account with its staff access, or null when nobody is signed in. */
async function readSnapshot(): Promise<SessionSnapshot | null> {
  return isRenderPass() ? readStaffSnapshotForRender() : readStaffSnapshotForRequest();
}

function toStaffSession(snapshot: SessionSnapshot | null): StaffSession | null {
  return snapshot?.access ? { user: snapshot.user, access: snapshot.access } : null;
}

/** The signed-in account's staff session, or null (signed out, disabled, customer). Never redirects. */
export async function getCurrentStaff(): Promise<StaffSession | null> {
  return toStaffSession(await readSnapshot());
}

/**
 * The signed-in staff member, for layouts, pages and render services. Signed out: a redirect to sign in,
 * back to `nextPath` (the overview by default). A customer: not found. A password change due: a redirect
 * to the account settings, where the notice asks for a new one.
 */
export async function requireStaff(nextPath?: string): Promise<StaffSession> {
  const snapshot = await readSnapshot();
  if (!snapshot) redirect(routes.signIn(nextPath ?? routes.admin()));
  const staff = toStaffSession(snapshot);
  if (!staff) notFound();
  if (staff.access.mustChangePassword) redirect(routes.accountPasswordRequired());
  return staff;
}

/** `requireStaff`, then the requirement; without it, not found. For a page or a page's data component only. */
export async function requirePermission(requirement: AccessRequirement, nextPath?: string): Promise<StaffSession> {
  const staff = await requireStaff(nextPath);
  if (!can(staff.access, requirement)) notFound();
  return staff;
}

/**
 * The first line of every admin action and write service, on the live request read. Signed out: a
 * redirect to sign in. A customer: not found. Staff whose password change is due, or who lack the
 * requirement: FORBIDDEN, returned and never thrown (pass it to `refused()` in an action).
 */
export async function authorize(requirement: AccessRequirement): Promise<ActionResult<StaffSession>> {
  const snapshot = await readStaffSnapshotForRequest();
  if (!snapshot) redirect(routes.signIn(routes.admin()));
  const staff = toStaffSession(snapshot);
  if (!staff) notFound();
  if (staff.access.mustChangePassword) return fail("FORBIDDEN", CHANGE_PASSWORD_FIRST_MESSAGE);
  if (!can(staff.access, requirement)) return fail("FORBIDDEN", forbiddenMessage(staff.access, requirement));
  return ok(staff);
}

/**
 * Route handlers: the staff session when it meets the requirement, on the live request read, else null,
 * for whatever reason (signed out, disabled, customer, password due, missing permission). The handler
 * answers null with its bare 404, which tells nobody which of those it was.
 */
export async function authorizeRequest(requirement: AccessRequirement): Promise<StaffSession | null> {
  const staff = toStaffSession(await readStaffSnapshotForRequest());
  if (!staff || staff.access.mustChangePassword || !can(staff.access, requirement)) return null;
  return staff;
}

/**
 * Whether the signed-in account is active staff, for the store header's Admin link. During a render it
 * is the same cached "minutes" read as `getCurrentUser`, so the link costs no extra lookup; a stale link
 * is harmless, because every admin page checks for itself.
 */
export async function isCurrentUserStaff(): Promise<boolean> {
  if (isRenderPass()) return (await readSessionForRender())?.isStaff ?? false;
  return Boolean((await readStaffSnapshotForRequest())?.access);
}
