/**
 * The admin's users area: the URL state of the users list and the inputs of every account action,
 * worded for the person filling them in about someone else ("Enter their first name"). Pure, so the
 * pages, the forms, the actions and the services parse the same way.
 *
 * Passwords are never trimmed and never echoed back to a form: the readers below keep them out of the
 * `values` they return, so an answer can repeat what was typed without repeating a password.
 */
import { z } from "zod";

import { defineAdminList } from "@/components/admin/kit/list-query";
import { routes } from "@/config/routes";
import { NAME_MAX_LENGTH, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/validation/account";
import { EMAIL_INVALID_MESSAGE, EMAIL_MAX_LENGTH } from "@/lib/validation/email";
import { isValidEntityId } from "@/lib/validation/review";

// ───────────────────────────── The list ─────────────────────────────

/** The role filter's fixed choices; any other value is a role id. */
export const USER_KIND_FILTERS = ["customers", "staff"] as const;
export const USER_STATUS_FILTERS = ["active", "disabled", "password_due"] as const;
export const USER_SIGN_IN_FILTERS = ["7d", "30d", "never"] as const;

export type UserKindFilter = (typeof USER_KIND_FILTERS)[number];
export type UserStatusFilter = (typeof USER_STATUS_FILTERS)[number];
export type UserSignInFilter = (typeof USER_SIGN_IN_FILTERS)[number];

/** "customers", "staff", or one role's id. */
const roleFilterSchema = z.union([z.enum(USER_KIND_FILTERS), z.string().refine(isValidEntityId)]);

/**
 * Every account, customers and staff, newest first. "Last sign-in" puts accounts that never signed
 * in last in both directions; "Name" reads first name, then last name.
 */
export const USER_LIST = defineAdminList({
  path: routes.adminUsers(),
  sorts: { joined: "desc", lastSignIn: "desc", name: "asc" },
  defaultSort: "joined",
  filters: {
    role: roleFilterSchema,
    status: z.enum(USER_STATUS_FILTERS),
    signedIn: z.enum(USER_SIGN_IN_FILTERS),
  },
});
export type UserListQuery = ReturnType<typeof USER_LIST.parse>;
export type UserSort = UserListQuery["sort"];

/** `?created=1` on an account's sheet: it was just made with a typed password, and the sheet says so. */
export const USER_CREATED_PARAM = "created";

// ───────────────────────────── Fields ─────────────────────────────

/** The names the forms post. */
export const USER_FIELDS = {
  userId: "userId",
  firstName: "firstName",
  lastName: "lastName",
  email: "email",
  roleId: "roleId",
  expectedRoleId: "expectedRoleId",
  passwordMode: "passwordMode",
  password: "password",
  passwordConfirm: "passwordConfirm",
  currentPassword: "currentPassword",
  confirmEmail: "confirmEmail",
} as const;

/** Fields that hold a password: never trimmed, never echoed back. */
const SECRET_FIELDS: ReadonlySet<string> = new Set([
  USER_FIELDS.password,
  USER_FIELDS.passwordConfirm,
  USER_FIELDS.currentPassword,
]);

export const PASSWORD_MODES = ["generate", "type"] as const;
export type PasswordMode = (typeof PASSWORD_MODES)[number];

export const UNKNOWN_ACCOUNT_MESSAGE = "This account does not exist.";
export const UNKNOWN_ROLE_MESSAGE = "This role does not exist.";
export const PASSWORDS_DIFFER_MESSAGE = "The two passwords differ";
export const CONFIRM_EMAIL_MESSAGE = "Type their email exactly as shown to confirm";

const personName = (which: "first" | "last") =>
  z
    .string({ error: `Enter their ${which} name` })
    .trim()
    .min(1, `Enter their ${which} name`)
    .max(NAME_MAX_LENGTH, `Keep it to ${NAME_MAX_LENGTH} characters`);

/** The shared address rule (src/lib/validation/email.ts), asking for someone else's address. */
const theirEmail = z
  .string({ error: "Enter their email address" })
  .trim()
  .toLowerCase()
  .min(1, "Enter their email address")
  .pipe(z.email(EMAIL_INVALID_MESSAGE).max(EMAIL_MAX_LENGTH, EMAIL_INVALID_MESSAGE));

/** A password someone chooses for another account. */
export const chosenPassword = z
  .string({ error: "Choose a password" })
  .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters`)
  .max(PASSWORD_MAX_LENGTH, `Keep it to ${PASSWORD_MAX_LENGTH} characters`);

/** The actor's own password: "" when the dialog asks none; the service requires it when step-up applies. */
const actorPassword = z.string().max(PASSWORD_MAX_LENGTH, "That is not your password.");

/** An account's id from a client: the shape of a cuid, so junk never reaches a query. */
export const userIdSchema = z.string().trim().refine(isValidEntityId, UNKNOWN_ACCOUNT_MESSAGE);

/** A role's id, or "" for none (a customer). Returned as null for none. */
const optionalRoleId = z
  .string()
  .trim()
  .refine((value) => value === "" || isValidEntityId(value), UNKNOWN_ROLE_MESSAGE)
  .transform((value) => (value === "" ? null : value));

const passwordMode = z.enum(PASSWORD_MODES, "Choose how the password is set");
const typedPassword = z.string().max(PASSWORD_MAX_LENGTH, `Keep it to ${PASSWORD_MAX_LENGTH} characters`);

interface PasswordChoice {
  passwordMode: PasswordMode;
  password: string;
  passwordConfirm: string;
}

/** A typed password must meet the policy and be typed twice alike; a generated one needs neither field. */
function checkTypedPassword(input: PasswordChoice, context: z.RefinementCtx): void {
  if (input.passwordMode !== "type") return;
  const chosen = chosenPassword.safeParse(input.password);
  if (!chosen.success) {
    context.addIssue({ code: "custom", path: [USER_FIELDS.password], message: chosen.error.issues[0]?.message ?? "Choose a password" });
    return;
  }
  if (input.password !== input.passwordConfirm) {
    context.addIssue({ code: "custom", path: [USER_FIELDS.passwordConfirm], message: PASSWORDS_DIFFER_MESSAGE });
  }
}

/** The password to set, null when the server generates one; the confirmation has done its job. */
function typedOrNull<T extends PasswordChoice>(input: T): Omit<T, "password" | "passwordConfirm"> & { password: string | null } {
  const rest: Omit<T, "password" | "passwordConfirm"> & Partial<PasswordChoice> = { ...input };
  delete rest.passwordConfirm;
  return { ...rest, password: input.passwordMode === "type" ? input.password : null };
}

// ───────────────────────────── Schemas ─────────────────────────────

/** A new account: a customer (`roleId` "") or staff with a role, and how its first password is set. */
export const userCreateSchema = z
  .object({
    firstName: personName("first"),
    lastName: personName("last"),
    email: theirEmail,
    roleId: optionalRoleId,
    passwordMode,
    password: typedPassword,
    passwordConfirm: typedPassword,
    currentPassword: actorPassword,
  })
  .superRefine(checkTypedPassword)
  .transform(typedOrNull);
export type UserCreateInput = z.output<typeof userCreateSchema>;

/**
 * Give, change or remove (`roleId` "") an account's staff role. `expectedRoleId` is the role the
 * dialog showed ("" for a customer): if the account holds another one by now, the change is refused.
 */
export const userRoleChangeSchema = z.object({
  userId: userIdSchema,
  roleId: optionalRoleId,
  expectedRoleId: optionalRoleId,
  currentPassword: actorPassword,
});
export type UserRoleChangeInput = z.output<typeof userRoleChangeSchema>;

/** Disable or enable sign-in. */
export const userStatusSchema = z.object({ userId: userIdSchema, currentPassword: actorPassword });
export type UserStatusInput = z.output<typeof userStatusSchema>;

/** Set a new password for an account: generated (shown once) or typed. */
export const userPasswordResetSchema = z
  .object({
    userId: userIdSchema,
    passwordMode,
    password: typedPassword,
    passwordConfirm: typedPassword,
    currentPassword: actorPassword,
  })
  .superRefine(checkTypedPassword)
  .transform(typedOrNull);
export type UserPasswordResetInput = z.output<typeof userPasswordResetSchema>;

/** Delete an account. The service compares `confirmEmail` with the account's, trimmed and lower-cased. */
export const userDeleteSchema = z.object({
  userId: userIdSchema,
  confirmEmail: z.string().max(EMAIL_MAX_LENGTH, CONFIRM_EMAIL_MESSAGE),
  currentPassword: actorPassword,
});
export type UserDeleteInput = z.output<typeof userDeleteSchema>;

/** Shortest search the role sheet's "Add member" runs: two characters already narrow a shop's accounts. */
export const MEMBER_SEARCH_MIN_LENGTH = 2;
export const MEMBER_SEARCH_MAX_LENGTH = 100;

/** The role sheet's "Add member" search: accounts by name or email. */
export const memberSearchSchema = z.object({
  roleId: z.string().trim().refine(isValidEntityId, UNKNOWN_ROLE_MESSAGE),
  q: z
    .string()
    .trim()
    .min(MEMBER_SEARCH_MIN_LENGTH, `Type at least ${MEMBER_SEARCH_MIN_LENGTH} characters of a name or email`)
    .max(MEMBER_SEARCH_MAX_LENGTH, `Keep it to ${MEMBER_SEARCH_MAX_LENGTH} characters`),
});

// ───────────────────────────── Form readers ─────────────────────────────

/** What a posted form holds, field by field, and the same without its passwords, to echo back. */
export interface PostedForm {
  input: Record<string, string>;
  /** Never a password: safe for `FormState.values`. */
  values: Record<string, string>;
}

/** Read `names` from a posted form. Missing fields read as "" (the schema then says what is wrong). */
export function readPostedForm(formData: FormData, names: readonly string[]): PostedForm {
  const input: Record<string, string> = {};
  const values: Record<string, string> = {};
  for (const name of names) {
    const raw = formData.get(name);
    const value = typeof raw === "string" ? raw : "";
    input[name] = value;
    if (!SECRET_FIELDS.has(name)) values[name] = value;
  }
  return { input, values };
}

export const USER_CREATE_FIELD_NAMES = [
  USER_FIELDS.firstName,
  USER_FIELDS.lastName,
  USER_FIELDS.email,
  USER_FIELDS.roleId,
  USER_FIELDS.passwordMode,
  USER_FIELDS.password,
  USER_FIELDS.passwordConfirm,
  USER_FIELDS.currentPassword,
] as const;

export const USER_ROLE_CHANGE_FIELD_NAMES = [
  USER_FIELDS.userId,
  USER_FIELDS.roleId,
  USER_FIELDS.expectedRoleId,
  USER_FIELDS.currentPassword,
] as const;

export const USER_PASSWORD_RESET_FIELD_NAMES = [
  USER_FIELDS.userId,
  USER_FIELDS.passwordMode,
  USER_FIELDS.password,
  USER_FIELDS.passwordConfirm,
  USER_FIELDS.currentPassword,
] as const;
