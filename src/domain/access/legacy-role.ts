/**
 * The 0.3 admin flag. `User.role` stays only so that a rollback to 0.3.2, which authorizes on
 * `role === ADMIN`, fails closed: it reads ADMIN for active Owners alone, so a rollback promotes
 * nobody. Nothing in 0.4 authorizes on it; it is dropped in 0.5.0.
 */
import { Role } from "@/generated/prisma/enums";

export function legacyRoleFor(state: { isOwner: boolean; isDisabled: boolean }): Role {
  return state.isOwner && !state.isDisabled ? Role.ADMIN : Role.CUSTOMER;
}
