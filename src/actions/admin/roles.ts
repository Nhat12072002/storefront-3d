"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";

import { refused, refusedForm } from "@/actions/admin/refused";
import { routes } from "@/config/routes";
import { authorize } from "@/lib/auth";
import { staffRoleTag } from "@/lib/auth/session";
import { toFieldErrors } from "@/lib/validation/address";
import {
  UNKNOWN_ROLE_MESSAGE,
  readRoleForm,
  roleDeleteSchema,
  roleIdSchema,
  roleSheetSchema,
} from "@/lib/validation/admin/roles";
import { CHECK_FIELDS_MESSAGE } from "@/lib/validation/messages";
import { checkRateLimits } from "@/server/account/rate-limits";
import { createStaffRole, deleteStaffRole, updateStaffRole, type DeletedRole } from "@/server/admin/access/roles-write";
import { fail, type ActionError, type ActionResult, type FormState } from "@/types/action";

/*
 * Role actions of the admin (spec 5.7, 6). Each one checks `roles.manage` before it reads its input
 * (actions are public endpoints; a role without it is refused and its page re-rendered without the
 * control), validates the input, counts the write against the actor's budget of access writes, then
 * calls the roles service, which asks for the actor's password where a save adds keys and runs the
 * change in the access-write lock.
 *
 * After a save or a delete, the role's tag is expired: its members' cached access (and with it what
 * their browsers show of the admin) is read again. Their sessions stay; the next request reads the
 * new set. A new role grants nobody until assigned, so it has no tag to expire.
 */

type Refusal = { ok: false; error: ActionError };

/** Count the write against `accessWritesPerActor` before any password check or lock. */
async function overBudget(actorId: string): Promise<Refusal | null> {
  return checkRateLimits([{ limit: "accessWritesPerActor", subject: actorId }]);
}

/** A refused write as the form's error state; a refusal of the actor (FORBIDDEN) re-renders the page. */
function errorState(result: Refusal, values?: Record<string, string>): FormState {
  if (result.error.code === "FORBIDDEN") return { ...refusedForm(result), values };
  return { status: "error", message: result.error.message, fieldErrors: result.error.fieldErrors, values };
}

/**
 * Create a role, blank or a duplicate (`fromRoleId`); fields as in ROLE_FIELDS. On success, opens the
 * new role, or, when it was started from the add-account form (`returnTo=new-account`, the only value
 * kept), goes back there with the new role chosen.
 */
export async function createRoleAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const auth = await authorize("roles.manage");
  if (!auth.ok) return refusedForm(auth);
  const { input, values } = readRoleForm(formData);
  const parsed = roleSheetSchema.safeParse(input);
  if (!parsed.success) {
    return { status: "error", message: CHECK_FIELDS_MESSAGE, fieldErrors: toFieldErrors(parsed.error), values };
  }
  const limited = await overBudget(auth.data.user.id);
  if (limited) return errorState(limited, values);

  const result = await createStaffRole(parsed.data);
  if (!result.ok) return errorState(result, values);
  // The roles list kept for back and forward navigation goes, so it shows the new role.
  refresh();
  const { roleId } = result.data;
  redirect(parsed.data.returnTo ? routes.adminUserNew(roleId) : routes.adminRole(roleId));
}

/**
 * Save a role, bound to it on its sheet; fields as in ROLE_FIELDS, with the `version` the sheet opened
 * with and, when keys are added, the actor's `currentPassword`.
 */
export async function updateRoleAction(roleId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const auth = await authorize("roles.manage");
  if (!auth.ok) return refusedForm(auth);
  const { input, values } = readRoleForm(formData);
  const id = roleIdSchema.safeParse(roleId);
  if (!id.success) return { status: "error", message: UNKNOWN_ROLE_MESSAGE, values };
  const parsed = roleSheetSchema.safeParse(input);
  if (!parsed.success) {
    return { status: "error", message: CHECK_FIELDS_MESSAGE, fieldErrors: toFieldErrors(parsed.error), values };
  }
  const limited = await overBudget(auth.data.user.id);
  if (limited) return errorState(limited, values);

  const result = await updateStaffRole(id.data, parsed.data);
  if (!result.ok) return errorState(result, values);
  if (!result.data.changed) return { status: "success", message: result.message };
  updateTag(staffRoleTag(id.data));
  refresh();
  const { members, added, removed } = result.data;
  const keysChanged = added.length + removed.length > 0;
  return {
    status: "success",
    message:
      keysChanged && members > 0
        ? "The role is saved. Its members' next page load uses the new permissions."
        : "The role is saved.",
  };
}

/**
 * Delete a role without members, bound to it and to the version its sheet showed (ConfirmDialog,
 * which then opens the roles list).
 */
export async function deleteRoleAction(roleId: string, version: number): Promise<ActionResult<DeletedRole>> {
  const auth = await authorize("roles.manage");
  if (!auth.ok) return refused(auth);
  const parsed = roleDeleteSchema.safeParse({ roleId, version });
  if (!parsed.success) return fail("VALIDATION", UNKNOWN_ROLE_MESSAGE);
  const limited = await overBudget(auth.data.user.id);
  if (limited) return limited;

  const result = await deleteStaffRole(parsed.data);
  if (!result.ok) return result.error.code === "FORBIDDEN" ? refused(result) : result;
  updateTag(staffRoleTag(parsed.data.roleId));
  return { ...result, message: `The ${result.data.name} role is deleted.` };
}
