/**
 * Staff access contracts: what a requirement is, what the server knows about a signed-in staff
 * member, and the DTOs of the users, roles and audit pages.
 *
 * `StaffAccess` stays on the server: components get booleans, section keys and the role name,
 * never the key set. The DTOs below are for pages gated by users.view, roles.view or audit.view.
 */
import type { AccessEventOutcome, AccessTargetType } from "@/domain/access/events";
import type { Permission } from "@/domain/access/permissions";
import type { AccessDescription } from "@/domain/access/summaries";

import type { SessionUser } from "./account";

export type { Permission, PermissionArea } from "@/domain/access/permissions";

export type PermissionRequirement = Permission | { allOf: readonly Permission[] } | { anyOf: readonly Permission[] };
/** "staff": any staff account. "owner": Owners only (the deny-by-default path rule). */
export type AccessRequirement = PermissionRequirement | "staff" | "owner";

export interface StaffAccess {
  roleId: string;
  roleName: string;
  isOwner: boolean;
  /** Effective keys: closed; every key for the Owner. Server-only: never pass to a Client Component. */
  permissions: readonly Permission[];
  mustChangePassword: boolean;
}

export interface StaffSession {
  user: SessionUser;
  access: StaffAccess;
}

/** The actions of the account sheet. */
export type UserAction = "change_role" | "disable" | "enable" | "reset_password" | "sign_out" | "delete";

/**
 * How the sheet offers an action, decided on the server by src/domain/access/rules.ts: hidden
 * without its key, disabled with the reason as a hint when a rule blocks it, and otherwise enabled,
 * asking for the actor's password when the write needs step-up.
 */
export type UserActionState = "hidden" | { enabled: true; stepUp: boolean } | { enabled: false; reason: string };

/** "password_due": the password was set by staff and the holder has not replaced it yet. */
export type AccountStatus = "active" | "disabled" | "password_due";

/** A role as an account row shows it. */
export interface StaffRoleRef {
  id: string;
  name: string;
  isOwner: boolean;
}

/** Row in the users list. `role` is null for a customer. */
export interface AdminUserRowDTO {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: StaffRoleRef | null;
  status: AccountStatus;
  lastSignInAt: string | null;
  createdAt: string;
}

/** The account sheet. */
export interface AdminUserDetailDTO extends AdminUserRowDTO {
  phone: string | null;
  marketingOptIn: boolean;
  disabledAt: string | null;
  passwordChangeRequired: boolean;
  /** Null for a customer. */
  access: {
    description: AccessDescription;
    assignedAt: string;
    /** Null when the migration or a script assigned it, or that account is gone. */
    assignedBy: { id: string; name: string } | null;
  } | null;
  /** Counts only: the sheet never shows session ids or IP addresses. */
  sessions: { active: number; lastSeenAt: string | null };
  orderCount: number;
  /** The last events about this account; null without audit.view. */
  recentEvents: AccessEventDTO[] | null;
  actions: Record<UserAction, UserActionState>;
}

/** Row in the roles list and column of the comparison grid. */
export interface StaffRoleSummaryDTO {
  id: string;
  name: string;
  description: string;
  /** "fixed" for Owner, "preset" for the other preset ids, null for a role made in the admin. */
  mark: "fixed" | "preset" | null;
  /** Effective keys: every key for Owner. */
  permissions: Permission[];
  memberCount: number;
  updatedAt: string;
}

/** The role sheet. */
export interface StaffRoleDetailDTO extends StaffRoleSummaryDTO {
  /** Posted back with a save; a newer one in the database means someone saved in between. */
  version: number;
  /** Null without users.view: the count alone is shown. */
  members: { id: string; name: string; email: string }[] | null;
  /** Why the actor cannot edit this role, or null when they can. */
  readOnlyReason: string | null;
  /** Why the actor cannot delete this role, or null when they can. */
  deleteBlockedReason: string | null;
}

/** Row in the audit log. Names, emails and role names are as they were at the time. */
export interface AccessEventDTO {
  id: string;
  createdAt: string;
  /** An AccessEventAction, kept as text: rows outlive the code that wrote them. */
  action: string;
  outcome: AccessEventOutcome;
  /** describeAccessEvent's sentence. */
  summary: string;
  actor: { id: string | null; name: string; email: string | null; roleName: string | null };
  target: { type: AccessTargetType; id: string | null; name: string | null; email: string | null; exists: boolean };
  /** Null when the row's details no longer parse: the log shows "Details unavailable". */
  details: {
    facts: { term: string; description: string }[];
    added: string[];
    removed: string[];
  } | null;
  ipAddress: string | null;
}
