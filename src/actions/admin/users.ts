"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";

import { refused, refusedForm } from "@/actions/admin/refused";
import { routes } from "@/config/routes";
import { authorize } from "@/lib/auth";
import { sessionUserTag } from "@/lib/auth/session";
import { toFieldErrors } from "@/lib/validation/address";
import {
  UNKNOWN_ACCOUNT_MESSAGE,
  USER_CREATED_PARAM,
  USER_CREATE_FIELD_NAMES,
  USER_PASSWORD_RESET_FIELD_NAMES,
  USER_ROLE_CHANGE_FIELD_NAMES,
  memberSearchSchema,
  readPostedForm,
  userCreateSchema,
  userDeleteSchema,
  userIdSchema,
  userPasswordResetSchema,
  userRoleChangeSchema,
  userStatusSchema,
} from "@/lib/validation/admin/users";
import { CHECK_FIELDS_MESSAGE } from "@/lib/validation/messages";
import { checkRateLimits } from "@/server/account/rate-limits";
import { actorAccessOf } from "@/server/admin/access/accounts";
import { searchRoleCandidates, type RoleCandidateDTO } from "@/server/admin/access/users-read";
import {
  changeUserRole,
  createUser,
  deleteUser,
  resetUserPassword,
  setUserDisabled,
  signOutUserEverywhere,
  type DeletedAccount,
  type SignedOutAccount,
  type StatusChanged,
} from "@/server/admin/access/users-write";
import { fail, type ActionError, type ActionResult, type FormState } from "@/types/action";

/*
 * Account actions of the admin (spec 5, 6). Each one checks its permission before it reads its input
 * (actions are public endpoints; a role without it is refused and its page re-rendered without the
 * control), validates the input, counts the write against the actor's budget of access writes, then
 * calls the users service, which asks for the actor's password where the write needs it and runs the
 * change in the access-write lock.
 *
 * After a change, the account's session tag is expired (its cached session read, and with it what its
 * browser shows of the admin, goes at once) and the page that made the change re-renders.
 *
 * Passwords never come back in `values`, in a message or in a URL. A generated one comes back once,
 * in `data`, to the browser that asked for it.
 */

/** What the add-account and reset dialogs get back: the account, and the generated password, once. */
export interface PasswordAnswer {
  userId: string;
  /** Null when the password was typed. */
  password: string | null;
}

/** The confirm dialogs' input: the actor's password when the dialog asks it, and the typed confirmation. */
export interface ConfirmInput {
  password?: string;
  confirmation?: string;
}

type Refusal = { ok: false; error: ActionError };

function textOf(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** Count the write against `accessWritesPerActor` before any password check or lock. */
async function overBudget(actorId: string): Promise<Refusal | null> {
  return checkRateLimits([{ limit: "accessWritesPerActor", subject: actorId }]);
}

/** A refused write as a form's error state; a refusal of the actor (FORBIDDEN) re-renders the page. */
function errorState<TData>(result: Refusal, values?: Record<string, string>): FormState<TData> {
  if (result.error.code === "FORBIDDEN") return { ...refusedForm<TData>(result), values };
  return { status: "error", message: result.error.message, fieldErrors: result.error.fieldErrors, values };
}

/** A refused write as an ActionResult; a refusal of the actor re-renders the page. */
function errorResult(result: Refusal): Refusal {
  return result.error.code === "FORBIDDEN" ? refused(result) : result;
}

/** The account's browsers lose what they cached of its access; the page that acted shows the change. */
function showChange(userId: string): void {
  updateTag(sessionUserTag(userId));
  refresh();
}

/**
 * Create an account (`users.create`; a staff role also needs `users.assign_role` and the actor's
 * password). A typed password opens the new sheet with a "created" notice; a generated one comes back
 * in `data`, for the form to show once before it opens the sheet.
 */
export async function createUserAction(_previous: FormState<unknown>, formData: FormData): Promise<FormState<PasswordAnswer>> {
  const auth = await authorize("users.create");
  if (!auth.ok) return refusedForm(auth);
  const { input, values } = readPostedForm(formData, USER_CREATE_FIELD_NAMES);
  const parsed = userCreateSchema.safeParse(input);
  if (!parsed.success) {
    return { status: "error", message: CHECK_FIELDS_MESSAGE, fieldErrors: toFieldErrors(parsed.error), values };
  }
  const limited = await overBudget(auth.data.user.id);
  if (limited) return errorState(limited, values);

  const result = await createUser(parsed.data);
  if (!result.ok) return errorState(result, values);
  const { userId, password } = result.data;
  if (password === null) redirect(`${routes.adminUser(userId)}?${USER_CREATED_PARAM}=1`);
  return { status: "success", message: "The account is created.", data: { userId, password } };
}

/**
 * Give, change or remove an account's staff role (`users.assign_role`), from the account sheet or from
 * a role sheet's members panel: both post `userId`, `roleId` ("" for none), `expectedRoleId` (the role
 * they showed, "" for a customer) and, when the change raises access, `currentPassword`.
 */
export async function changeUserRoleAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const auth = await authorize("users.assign_role");
  if (!auth.ok) return refusedForm(auth);
  const { input, values } = readPostedForm(formData, USER_ROLE_CHANGE_FIELD_NAMES);
  const parsed = userRoleChangeSchema.safeParse(input);
  if (!parsed.success) {
    return { status: "error", message: CHECK_FIELDS_MESSAGE, fieldErrors: toFieldErrors(parsed.error), values };
  }
  const limited = await overBudget(auth.data.user.id);
  if (limited) return errorState(limited, values);

  const result = await changeUserRole(parsed.data);
  if (!result.ok) return errorState(result, values);
  showChange(parsed.data.userId);
  const { name, to, sessionsEnded } = result.data;
  const changed = to ? `${name} now holds the ${to.name} role.` : `${name} no longer holds a staff role.`;
  return { status: "success", message: sessionsEnded > 0 ? `${changed} They are signed out everywhere.` : changed };
}

async function setDisabled(userId: string, input: ConfirmInput | undefined, disabled: boolean): Promise<ActionResult<StatusChanged>> {
  const auth = await authorize("users.disable");
  if (!auth.ok) return refused(auth);
  const parsed = userStatusSchema.safeParse({ userId, currentPassword: textOf(input?.password) });
  if (!parsed.success) return fail("VALIDATION", UNKNOWN_ACCOUNT_MESSAGE);
  const limited = await overBudget(auth.data.user.id);
  if (limited) return limited;

  const result = await setUserDisabled(parsed.data, disabled);
  if (!result.ok) return errorResult(result);
  showChange(parsed.data.userId);
  const { name } = result.data;
  return { ...result, message: disabled ? `${name} can no longer sign in.` : `${name} can sign in again.` };
}

/** Disable sign-in, bound to the account on its sheet (`users.disable`; an Owner also needs the password). */
export async function disableUserAction(userId: string, input?: ConfirmInput): Promise<ActionResult<StatusChanged>> {
  return setDisabled(userId, input, true);
}

/** Enable sign-in again, bound to the account on its sheet (`users.disable`, with the actor's password). */
export async function enableUserAction(userId: string, input?: ConfirmInput): Promise<ActionResult<StatusChanged>> {
  return setDisabled(userId, input, false);
}

/**
 * Set a new password for an account (`users.reset_password`, with the actor's password). A generated
 * one comes back in `data`, once; a typed one does not come back at all.
 */
export async function resetUserPasswordAction(
  _previous: FormState<unknown>,
  formData: FormData,
): Promise<FormState<PasswordAnswer>> {
  const auth = await authorize("users.reset_password");
  if (!auth.ok) return refusedForm(auth);
  const { input, values } = readPostedForm(formData, USER_PASSWORD_RESET_FIELD_NAMES);
  const parsed = userPasswordResetSchema.safeParse(input);
  if (!parsed.success) {
    return { status: "error", message: CHECK_FIELDS_MESSAGE, fieldErrors: toFieldErrors(parsed.error), values };
  }
  const limited = await overBudget(auth.data.user.id);
  if (limited) return errorState(limited, values);

  const result = await resetUserPassword(parsed.data);
  if (!result.ok) return errorState(result, values);
  showChange(parsed.data.userId);
  const { name, password } = result.data;
  return {
    status: "success",
    message: `${name}'s password is reset. They are signed out everywhere.`,
    data: { userId: parsed.data.userId, password },
  };
}

/** End every session of an account, bound to it on its sheet (`users.sign_out`). */
export async function signOutUserEverywhereAction(userId: string): Promise<ActionResult<SignedOutAccount>> {
  const auth = await authorize("users.sign_out");
  if (!auth.ok) return refused(auth);
  const parsed = userIdSchema.safeParse(userId);
  if (!parsed.success) return fail("VALIDATION", UNKNOWN_ACCOUNT_MESSAGE);
  const limited = await overBudget(auth.data.user.id);
  if (limited) return limited;

  const result = await signOutUserEverywhere(parsed.data);
  if (!result.ok) return errorResult(result);
  showChange(parsed.data);
  return result;
}

/**
 * Delete a customer account, bound to it on its sheet (`users.delete`, with the actor's password and
 * the account's email typed to confirm). The dialog then opens the users list; nothing re-renders the
 * sheet of an account that is gone.
 */
export async function deleteUserAction(userId: string, input?: ConfirmInput): Promise<ActionResult<DeletedAccount>> {
  const auth = await authorize("users.delete");
  if (!auth.ok) return refused(auth);
  const parsed = userDeleteSchema.safeParse({
    userId,
    confirmEmail: textOf(input?.confirmation),
    currentPassword: textOf(input?.password),
  });
  if (!parsed.success) return fail("VALIDATION", UNKNOWN_ACCOUNT_MESSAGE);
  const limited = await overBudget(auth.data.user.id);
  if (limited) return limited;

  const result = await deleteUser(parsed.data);
  if (!result.ok) return errorResult(result);
  updateTag(sessionUserTag(parsed.data.userId));
  return { ...result, message: `${result.data.name}'s account is deleted.` };
}

/**
 * The role sheet's "Add member" search (`users.assign_role`), bound to the role: accounts by name or
 * email that could be given it. A read, so it counts against no write budget.
 */
export async function searchRoleCandidatesAction(
  roleId: string,
  _previous: FormState<unknown>,
  formData: FormData,
): Promise<FormState<RoleCandidateDTO[]>> {
  const auth = await authorize("users.assign_role");
  if (!auth.ok) return refusedForm(auth);
  const q = textOf(formData.get("q"));
  const parsed = memberSearchSchema.safeParse({ roleId, q });
  if (!parsed.success) {
    return { status: "error", message: CHECK_FIELDS_MESSAGE, fieldErrors: toFieldErrors(parsed.error), values: { q } };
  }
  const result = await searchRoleCandidates(actorAccessOf(auth.data), parsed.data.roleId, parsed.data.q);
  if (!result.ok) return errorState(result, { q });
  return { status: "success", data: result.data, values: { q } };
}
