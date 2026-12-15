/**
 * The one access check: does this staff access meet this requirement? Pure, and it imports types
 * only, so a client bundle that checks a path rule (admin-sections.ts) does not pull in the
 * permission catalogue with its labels and descriptions.
 *
 * `access.permissions` is the effective set (closed, every key for the Owner), so a plain lookup is
 * enough here: implications were applied when the set was read.
 */
import type { AccessRequirement, Permission, StaffAccess } from "@/types/access";

/** No access (signed out, customer) is never enough; the Owner meets every requirement. */
export function can(access: StaffAccess | null, requirement: AccessRequirement): boolean {
  if (!access) return false;
  if (requirement === "staff") return true;
  if (requirement === "owner") return access.isOwner;
  if (access.isOwner) return true;
  const held = (key: Permission) => access.permissions.includes(key);
  if (typeof requirement === "string") return held(requirement);
  return "allOf" in requirement ? requirement.allOf.every(held) : requirement.anyOf.some(held);
}
