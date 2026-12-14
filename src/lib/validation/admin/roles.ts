/**
 * The admin's roles area: the role sheet's fields and rules, the delete confirmation, and the new-role
 * page's URL. Pure, so the editor, the actions and the services check a role the same way. Worded for
 * the person shaping a role for others ("Name the role").
 *
 * Permissions arrive as the keys the editor holds, implied keys included or not: an unknown key is a
 * tampered or outdated form and is refused, and the rest are closed under implication here, so every
 * service compares closed sets.
 */
import { z } from "zod";

import { ROLE_RETURN_TO_NEW_ACCOUNT } from "@/config/routes";
import { ALL_PERMISSIONS, closePermissions, isPermission, type Permission } from "@/domain/access/permissions";
import { roleNameKey } from "@/domain/access/presets";
import { PASSWORD_MAX_LENGTH } from "@/lib/validation/account";
import { isValidEntityId } from "@/lib/validation/review";

export const ROLE_NAME_MIN_LENGTH = 2;
export const ROLE_NAME_MAX_LENGTH = 40;
export const ROLE_DESCRIPTION_MAX_LENGTH = 200;

/** The names the forms post. */
export const ROLE_FIELDS = {
  name: "name",
  description: "description",
  permissions: "permissions",
  version: "version",
  fromRoleId: "fromRoleId",
  returnTo: "returnTo",
  currentPassword: "currentPassword",
} as const;

/** Names that would read as something else in a role select: the Owner role's, and "no staff role". */
export const RESERVED_ROLE_NAME_KEYS: readonly string[] = ["owner", "customer", "none"];

export const UNKNOWN_ROLE_MESSAGE = "This role does not exist.";
export const RESERVED_ROLE_NAME_MESSAGE = "Owner, Customer and None are kept for the shop. Choose another name";
export const UNKNOWN_PERMISSION_MESSAGE = "This form lists a permission the shop no longer has. Reload the page.";
export const NO_PERMISSION_MESSAGE = "Choose at least one permission";

/** The only `returnTo` a new role keeps (see routes.adminRoleNewForAccount); anything else is ignored. */
export type RoleReturnTo = typeof ROLE_RETURN_TO_NEW_ACCOUNT;

export function parseRoleReturnTo(value: unknown): RoleReturnTo | null {
  return value === ROLE_RETURN_TO_NEW_ACCOUNT ? ROLE_RETURN_TO_NEW_ACCOUNT : null;
}

const WHITESPACE_RUN = /\s+/g;

/** "  Night   shift " is saved as "Night shift": what the role select and the audit log print. */
export function normalizeRoleName(name: string): string {
  return name.trim().replace(WHITESPACE_RUN, " ");
}

/** The name a duplicate starts with: "Copy of Support", cut to fit. */
export function copyRoleName(sourceName: string, attempt = 1): string {
  const suffix = attempt > 1 ? ` ${attempt}` : "";
  const base = normalizeRoleName(`Copy of ${sourceName}`).slice(0, ROLE_NAME_MAX_LENGTH - suffix.length).trimEnd();
  return `${base}${suffix}`;
}

export function isReservedRoleName(name: string): boolean {
  return RESERVED_ROLE_NAME_KEYS.includes(roleNameKey(name));
}

/** A role's id from a client: the shape of a cuid or a preset id, so junk never reaches a query. */
export const roleIdSchema = z.string().trim().refine(isValidEntityId, UNKNOWN_ROLE_MESSAGE);

const roleName = z
  .string({ error: "Name the role" })
  .transform(normalizeRoleName)
  .pipe(
    z
      .string()
      .min(1, "Name the role")
      .min(ROLE_NAME_MIN_LENGTH, `Use at least ${ROLE_NAME_MIN_LENGTH} characters`)
      .max(ROLE_NAME_MAX_LENGTH, `Keep it to ${ROLE_NAME_MAX_LENGTH} characters`)
      .refine((name) => !isReservedRoleName(name), RESERVED_ROLE_NAME_MESSAGE),
  );

const roleDescription = z
  .string()
  .trim()
  .max(ROLE_DESCRIPTION_MAX_LENGTH, `Keep it to ${ROLE_DESCRIPTION_MAX_LENGTH} characters`);

/** The keys ticked, closed under implication. Unknown keys are refused, never dropped in silence. */
const rolePermissions = z
  .array(z.string())
  .max(ALL_PERMISSIONS.length, UNKNOWN_PERMISSION_MESSAGE)
  .refine((keys) => keys.every(isPermission), UNKNOWN_PERMISSION_MESSAGE)
  .transform((keys): Permission[] => closePermissions(keys))
  .refine((keys) => keys.length > 0, NO_PERMISSION_MESSAGE);

/** The version the sheet opened with: a save compares it with the stored one. 0 on a new role. */
const roleVersion = z.coerce.number({ error: UNKNOWN_ROLE_MESSAGE }).int(UNKNOWN_ROLE_MESSAGE).min(0, UNKNOWN_ROLE_MESSAGE);

/** A role's id, or "" for none. Returned as null for none. */
const optionalRoleId = z
  .string()
  .trim()
  .refine((value) => value === "" || isValidEntityId(value), UNKNOWN_ROLE_MESSAGE)
  .transform((value) => (value === "" ? null : value));

/** The actor's own password: "" when the review asks none; the service requires it when keys are added. */
const actorPassword = z.string().max(PASSWORD_MAX_LENGTH, "That is not your password.");

/**
 * The role sheet, for a new role and a stored one. `fromRoleId` is the role a duplicate started
 * from, recorded in the audit trail; `returnTo` sends a role made from the add-account form back there.
 */
export const roleSheetSchema = z.object({
  name: roleName,
  description: roleDescription,
  permissions: rolePermissions,
  version: roleVersion,
  fromRoleId: optionalRoleId,
  returnTo: z.string().transform(parseRoleReturnTo),
  currentPassword: actorPassword,
});
export type RoleSheetInput = z.output<typeof roleSheetSchema>;

/** Delete a role: it must still be the version the sheet showed. */
export const roleDeleteSchema = z.object({
  roleId: roleIdSchema,
  version: z.number({ error: UNKNOWN_ROLE_MESSAGE }).int(UNKNOWN_ROLE_MESSAGE).min(1, UNKNOWN_ROLE_MESSAGE),
});
export type RoleDeleteInput = z.output<typeof roleDeleteSchema>;

/** What a posted role sheet holds, and the same without the password and the keys, to echo back. */
export interface PostedRoleForm {
  input: {
    name: string;
    description: string;
    permissions: string[];
    version: string;
    fromRoleId: string;
    returnTo: string;
    currentPassword: string;
  };
  /** Never a password: safe for `FormState.values`. */
  values: Record<string, string>;
}

function textOf(formData: FormData, name: string): string {
  const raw = formData.get(name);
  return typeof raw === "string" ? raw : "";
}

/** Read a posted role sheet. Missing fields read as "" (the schema then says what is wrong). */
export function readRoleForm(formData: FormData): PostedRoleForm {
  const input = {
    name: textOf(formData, ROLE_FIELDS.name),
    description: textOf(formData, ROLE_FIELDS.description),
    permissions: formData.getAll(ROLE_FIELDS.permissions).filter((value): value is string => typeof value === "string"),
    version: textOf(formData, ROLE_FIELDS.version),
    fromRoleId: textOf(formData, ROLE_FIELDS.fromRoleId),
    returnTo: textOf(formData, ROLE_FIELDS.returnTo),
    currentPassword: textOf(formData, ROLE_FIELDS.currentPassword),
  };
  return { input, values: { name: input.name, description: input.description } };
}

/** The new-role page's URL: `?from=<id>` starts a duplicate, `?returnTo=new-account` goes back after. */
export interface NewRoleSearch {
  fromRoleId: string | null;
  returnTo: RoleReturnTo | null;
}

function firstOf(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Junk in either parameter is ignored: a blank role, and no way back but the roles list. */
export function parseNewRoleSearch(params: Record<string, string | string[] | undefined>): NewRoleSearch {
  const from = firstOf(params.from)?.trim();
  return {
    fromRoleId: from && isValidEntityId(from) ? from : null,
    returnTo: parseRoleReturnTo(firstOf(params.returnTo)),
  };
}
