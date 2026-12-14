/**
 * What staff read when the admin refuses something. A refusal names the role and the missing ability
 * in plain words, never a raw key, and says who can help, so a refused click leads somewhere.
 */
import type { AccessRequirement, StaffAccess } from "@/types/access";

import type { DenyReason } from "./rules";
import { phraseList } from "./summaries";

export const CHANGE_PASSWORD_FIRST_MESSAGE = "Choose a new password in your account settings before using the admin.";

const ASK_FOR_ACCESS = "Ask an Owner or someone who manages staff if you need it.";

/** Why an access write was refused, worded for the person who tried it. */
export const DENY_MESSAGES: Readonly<Record<DenyReason, string>> = {
  self: "This is your account: use Account settings.",
  owner_only: "Only an Owner can change an Owner or the Owner role.",
  outranked: "This account's access is not below yours.",
  role_above_you: "This role's access is not below yours.",
  own_role: "This is your own role: someone above you has to change it.",
  owner_role_fixed: "The Owner role holds every permission and cannot be changed or deleted.",
  last_owner: "The shop needs at least one active Owner.",
  role_in_use: "This role is still in use. Move its members to another role first.",
  remove_role_first: "Remove the staff role before deleting.",
  wrong_password: "Check your password.",
  stale: "This account's role changed since you opened this. Reload and try again.",
};

/** The version check on a role save: the role-side wording of `stale`. */
export const STALE_ROLE_MESSAGE = "This role changed since you opened it. Reload to see the changes.";

/**
 * The part of a requirement the access lacks, as a clause after "can't": "change prices", "cancel
 * orders or refund orders". The keys a refusal names are joined with "or": the role can do none of
 * them ("can't cancel orders and refund orders" would read as if one of the two were allowed).
 */
export function missingAbility(access: StaffAccess, requirement: AccessRequirement): string {
  // Every staff role meets "staff"; the clause is there so the function stays total.
  if (requirement === "staff") return "use the admin";
  if (requirement === "owner") return "do this: it is for Owners only";
  if (typeof requirement === "string") return phraseList([requirement]);
  if ("anyOf" in requirement) return phraseList(requirement.anyOf, "or");
  const lacking = requirement.allOf.filter((key) => !access.permissions.includes(key));
  return phraseList(lacking.length > 0 ? lacking : requirement.allOf, "or");
}

/** "Your role, Catalog editor, can't change prices. Ask an Owner or someone who manages staff if you need it." */
export function forbiddenMessage(access: StaffAccess, requirement: AccessRequirement): string {
  return `Your role, ${access.roleName}, can't ${missingAbility(access, requirement)}. ${ASK_FOR_ACCESS}`;
}

/**
 * What a view-only sheet cannot change: the requirement its changes need, worded by missingAbility,
 * or the area's noun when no single requirement says it ({ noun: "products" }: "change products").
 */
export type ViewOnlySubject = AccessRequirement | { noun: string };

/**
 * The top note of a sheet the role may open but not change (spec 5.9): "View only. Your role,
 * Viewer, can't change coupons." It names the role, so a missing Save reads as a decision, not a
 * fault. Worded on the server: a Client Component never sees the role's permissions.
 */
export function viewOnlyMessage(access: StaffAccess, subject: ViewOnlySubject): string {
  const ability =
    typeof subject === "object" && "noun" in subject ? `change ${subject.noun}` : missingAbility(access, subject);
  return `View only. Your role, ${access.roleName}, can't ${ability}.`;
}
