import "server-only";

import { io } from "next/cache";

import { pageWindow, type AdminListResult } from "@/components/admin/kit/list-query";
import {
  ALL_PERMISSIONS,
  DENY_MESSAGES,
  OWNER_ROLE_ID,
  can,
  checkRoleAssignment,
  describeAccess,
  effectivePermissions,
  requiresStepUp,
  type ActorAccess,
  type RoleSnapshot,
} from "@/domain/access";
import type { Prisma } from "@/generated/prisma/client";
import { getCurrentStaff, requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import type { UserListQuery, UserSignInFilter, UserStatusFilter } from "@/lib/validation/admin/users";
import { textContains } from "@/server/db/dialect";
import type {
  AccessEventDTO,
  AccessRequirement,
  AccountStatus,
  AdminUserDetailDTO,
  AdminUserRowDTO,
  StaffSession,
  UserActionState,
} from "@/types/access";
import { fail, ok, type ActionResult } from "@/types/action";

import {
  ABOVE_YOUR_ACCESS,
  ACCOUNT_ACCESS_SELECT,
  ROLE_ACCESS_SELECT,
  accountStatus,
  actorAccessOf,
  decideUserActions,
  heldRoleOf,
  personName,
  roleBlockedFor,
  roleChangeChoices,
  roleSnapshotOf,
  targetAccountOf,
  type RoleChangeChoice,
} from "./accounts";
import { ACCESS_EVENT_SELECT, toAccessEventDTOs } from "./audit-read";

/**
 * The users area's reads: the list and its figures, one account's sheet, the add-account form's
 * choices, and the role sheet's members panel with its "Add member" search. Each page read checks its
 * own permission first (users.view, users.create) and then leaves the prerender (`io`): accounts are
 * request data, and permission-filtered data never goes into a shared cache entry.
 *
 * No read here returns a password, a hash, a token, a session id or an IP address.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
/** "Signed in, last 30 days" and "Joined, last 30 days". */
const RECENT_DAYS = 30;
const SIGN_IN_WINDOWS: Readonly<Record<Exclude<UserSignInFilter, "never">, number>> = { "7d": 7, "30d": 30 };
/** The sheet's "Recent access changes". */
const RECENT_EVENT_COUNT = 10;
/** The role sheet's "Add member" search: enough to find someone, never a list of everyone. */
const CANDIDATE_SCAN_LIMIT = 25;
const CANDIDATE_RESULT_LIMIT = 8;
const WHITESPACE_RUN = /\s+/;

async function beginRead(requirement: AccessRequirement): Promise<StaffSession> {
  const staff = await requirePermission(requirement);
  await io();
  return staff;
}

function daysBefore(now: Date, days: number): Date {
  return new Date(now.getTime() - days * DAY_MS);
}

// ───────────────────────────── List ─────────────────────────────

const ROW_SELECT = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  disabledAt: true,
  passwordChangeRequired: true,
  lastLoginAt: true,
  createdAt: true,
  staffMembership: { select: { roleId: true, staffRole: { select: { name: true } } } },
} satisfies Prisma.UserSelect;

type UserRowRecord = Prisma.UserGetPayload<{ select: typeof ROW_SELECT }>;

function toUserRow(row: UserRowRecord): AdminUserRowDTO {
  const membership = row.staffMembership;
  return {
    id: row.id,
    email: row.email,
    firstName: row.firstName,
    lastName: row.lastName,
    role: membership
      ? { id: membership.roleId, name: membership.staffRole.name, isOwner: membership.roleId === OWNER_ROLE_ID }
      : null,
    status: accountStatus(row),
    lastSignInAt: row.lastLoginAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

const STATUS_WHERE: Readonly<Record<UserStatusFilter, Prisma.UserWhereInput>> = {
  active: { disabledAt: null, passwordChangeRequired: false },
  disabled: { disabledAt: { not: null } },
  password_due: { disabledAt: null, passwordChangeRequired: true },
};

function roleWhere(role: string): Prisma.UserWhereInput {
  if (role === "customers") return { staffMembership: { is: null } };
  if (role === "staff") return { staffMembership: { isNot: null } };
  return { staffMembership: { is: { roleId: role } } };
}

function signInWhere(filter: UserSignInFilter, now: Date): Prisma.UserWhereInput {
  if (filter === "never") return { lastLoginAt: null };
  return { lastLoginAt: { gte: daysBefore(now, SIGN_IN_WINDOWS[filter]) } };
}

/** Each word in the first name, the last name or the email, in any letter case: "lan tr" finds Lan Tran. */
function searchWhere(q: string): Prisma.UserWhereInput[] {
  return q
    .split(WHITESPACE_RUN)
    .filter(Boolean)
    .map((word) => ({
      OR: [{ firstName: textContains(word) }, { lastName: textContains(word) }, { email: textContains(word) }],
    }));
}

function userWhere({ q, filters }: UserListQuery, now: Date): Prisma.UserWhereInput {
  const and: Prisma.UserWhereInput[] = searchWhere(q);
  if (filters.role) and.push(roleWhere(filters.role));
  if (filters.status) and.push(STATUS_WHERE[filters.status]);
  if (filters.signedIn) and.push(signInWhere(filters.signedIn, now));
  return and.length > 0 ? { AND: and } : {};
}

function userOrderBy({ sort, dir }: UserListQuery): Prisma.UserOrderByWithRelationInput[] {
  switch (sort) {
    case "lastSignIn":
      return [{ lastLoginAt: { sort: dir, nulls: "last" } }, { id: dir }];
    case "name":
      return [{ firstName: dir }, { lastName: dir }, { id: dir }];
    case "joined":
      return [{ createdAt: dir }, { id: dir }];
  }
}

/** One page of every account, customers and staff. `now` exists for tests. */
export async function listAdminUsers(query: UserListQuery, now?: Date): Promise<AdminListResult<AdminUserRowDTO>> {
  await beginRead("users.view");
  const where = userWhere(query, now ?? new Date());
  const total = await db.user.count({ where });
  const window = pageWindow(total, query.page, query.perPage);
  const rows = await db.user.findMany({
    where,
    orderBy: userOrderBy(query),
    skip: window.skip,
    take: window.take,
    select: ROW_SELECT,
  });
  return { items: rows.map(toUserRow), total, page: window.page, pageCount: window.pageCount, perPage: query.perPage };
}

export interface RoleFilterOption {
  id: string;
  name: string;
}

/** The roles the list's role filter offers, Owner first, then by name. */
export async function listUserRoleFilterOptions(): Promise<RoleFilterOption[]> {
  await beginRead("users.view");
  const roles = await db.staffRole.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } });
  return [...roles].sort((a, b) => Number(b.id === OWNER_ROLE_ID) - Number(a.id === OWNER_ROLE_ID));
}

export interface AdminUserFigures {
  accounts: number;
  staff: number;
  signedInRecently: number;
  joinedRecently: number;
  disabled: number;
  /** The window of the two "recently" figures, in days. */
  recentDays: number;
}

/** The figures above the list. `now` exists for tests. */
export async function getUserFigures(now?: Date): Promise<AdminUserFigures> {
  await beginRead("users.view");
  const since = daysBefore(now ?? new Date(), RECENT_DAYS);
  const [accounts, staff, signedInRecently, joinedRecently, disabled] = await Promise.all([
    db.user.count(),
    db.user.count({ where: { staffMembership: { isNot: null } } }),
    db.user.count({ where: { lastLoginAt: { gte: since } } }),
    db.user.count({ where: { createdAt: { gte: since } } }),
    db.user.count({ where: { disabledAt: { not: null } } }),
  ]);
  return { accounts, staff, signedInRecently, joinedRecently, disabled, recentDays: RECENT_DAYS };
}

// ───────────────────────────── Sheet ─────────────────────────────

/** The sheet of one account, with the role-change dialog's choices. */
export interface AdminUserSheet extends AdminUserDetailDTO {
  /** Null when the actor may not change the role (no users.assign_role, or a rule blocks it). */
  roleChoices: RoleChangeChoice[] | null;
  /** The account is a customer the actor may open in the customers area (customers.view). */
  canOpenCustomer: boolean;
  /** The actor may search the orders list (orders.view). */
  canOpenOrders: boolean;
  /** The actor may open the role's sheet (roles.view). */
  canOpenRole: boolean;
  /** The actor may open the audit log (audit.view). */
  canOpenAudit: boolean;
  /** Reviews written from the account: they stay, unlinked, if it is deleted. */
  reviewCount: number;
  /** The actor may search subscribers and messages, which are kept by email (newsletter.view, messages.view). */
  canOpenNewsletter: boolean;
  canOpenMessages: boolean;
}

/** Every role, Owner first, then by name, as the rules see them. */
async function readAllRoles(): Promise<RoleSnapshot[]> {
  const rows = await db.staffRole.findMany({ select: ROLE_ACCESS_SELECT, orderBy: { name: "asc" } });
  const roles = rows.map(roleSnapshotOf);
  return [...roles].sort((a, b) => Number(b.id === OWNER_ROLE_ID) - Number(a.id === OWNER_ROLE_ID));
}

async function readAssigner(assignedById: string | null): Promise<{ id: string; name: string } | null> {
  if (!assignedById) return null;
  const assigner = await db.user.findUnique({ where: { id: assignedById }, select: { id: true, firstName: true, lastName: true } });
  return assigner ? { id: assigner.id, name: personName(assigner) } : null;
}

/** The latest rows about the account, worded and detailed as the audit log shows them. */
async function readRecentEvents(userId: string): Promise<AccessEventDTO[]> {
  const rows = await db.accessEvent.findMany({
    where: { targetType: "user", targetId: userId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: RECENT_EVENT_COUNT,
    select: ACCESS_EVENT_SELECT,
  });
  return toAccessEventDTOs(rows);
}

/**
 * One account (`users.view`), or null for an unknown id. The actions are decided for the signed-in
 * staff member: hidden without their key, disabled with the rule's reason, else enabled.
 */
export async function getAdminUser(userId: string, now?: Date): Promise<AdminUserSheet | null> {
  const staff = await beginRead("users.view");
  const row = await db.user.findUnique({
    where: { id: userId },
    select: {
      ...ACCOUNT_ACCESS_SELECT,
      phone: true,
      marketingOptIn: true,
      lastLoginAt: true,
      createdAt: true,
    },
  });
  if (!row) return null;

  const clock = now ?? new Date();
  const actor = actorAccessOf(staff);
  const target = targetAccountOf(row);
  const membership = row.staffMembership;
  const canSeeAudit = can(staff.access, "audit.view");
  const [orderCount, reviewCount, activeSessions, assignedBy, recentEvents] = await Promise.all([
    db.order.count({ where: { userId } }),
    db.review.count({ where: { userId } }),
    db.session.findMany({ where: { userId, expiresAt: { gt: clock } }, select: { lastSeenAt: true } }),
    readAssigner(membership?.assignedById ?? null),
    canSeeAudit ? readRecentEvents(userId) : Promise.resolve(null),
  ]);
  const actions = decideUserActions(actor, target, row.disabledAt !== null);
  const roleChoices = isEnabled(actions.change_role)
    ? roleChangeChoices(actor, target, heldRoleOf(row), await readAllRoles(), ALL_PERMISSIONS.length)
    : null;
  const lastSeen = activeSessions.reduce<Date | null>(
    (latest, session) => (latest === null || session.lastSeenAt > latest ? session.lastSeenAt : latest),
    null,
  );

  return {
    id: row.id,
    email: row.email,
    firstName: row.firstName,
    lastName: row.lastName,
    role: membership
      ? { id: membership.roleId, name: membership.staffRole.name, isOwner: membership.roleId === OWNER_ROLE_ID }
      : null,
    status: accountStatus(row),
    lastSignInAt: row.lastLoginAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    phone: row.phone,
    marketingOptIn: row.marketingOptIn,
    disabledAt: row.disabledAt?.toISOString() ?? null,
    passwordChangeRequired: row.passwordChangeRequired,
    access: membership
      ? {
          description: describeAccess(effectivePermissions(membership.roleId, membership.staffRole.permissions)),
          assignedAt: membership.assignedAt.toISOString(),
          assignedBy,
        }
      : null,
    sessions: { active: activeSessions.length, lastSeenAt: lastSeen?.toISOString() ?? null },
    orderCount,
    recentEvents,
    actions,
    roleChoices,
    canOpenCustomer: !membership && can(staff.access, "customers.view"),
    canOpenOrders: can(staff.access, "orders.view"),
    canOpenRole: can(staff.access, "roles.view"),
    canOpenAudit: canSeeAudit,
    reviewCount,
    canOpenNewsletter: can(staff.access, "newsletter.view"),
    canOpenMessages: can(staff.access, "messages.view"),
  };
}

function isEnabled(state: UserActionState): boolean {
  return state !== "hidden" && state.enabled;
}

/** Whether the account holds a staff role (`users.view`): the customers area sends such ids here. */
export async function isStaffAccount(userId: string): Promise<boolean> {
  await beginRead("users.view");
  const membership = await db.staffMember.findUnique({ where: { userId }, select: { userId: true } });
  return membership !== null;
}

// ───────────────────────────── Add account ─────────────────────────────

/** A role on the add-account form. */
export interface AccountRoleOption {
  id: string;
  name: string;
  description: string;
  /** "28 of 42 permissions". */
  countLabel: string;
  isOwner: boolean;
  /** "Above your access" when the actor may not hand it out; null when they may. */
  blockedReason: string | null;
}

export interface UserFormOptions {
  /** Every role; empty without users.assign_role (the form then makes customers only). */
  roles: AccountRoleOption[];
  canAssignRole: boolean;
  /** The "New role" link beside the role select (roles.manage). */
  canCreateRole: boolean;
  /** A role to start with (the one just made from this form's "New role"), when the actor may hand it out. */
  preselectedRoleId: string | null;
}

/** The add-account form's choices (`users.create`). `roleId`: a role to preselect, from the URL. */
export async function getUserFormOptions(roleId?: string | null): Promise<UserFormOptions> {
  const staff = await beginRead("users.create");
  const actor = actorAccessOf(staff);
  const canAssignRole = can(staff.access, "users.assign_role");
  if (!canAssignRole) return { roles: [], canAssignRole, canCreateRole: can(staff.access, "roles.manage"), preselectedRoleId: null };

  const rows = await db.staffRole.findMany({
    select: { ...ROLE_ACCESS_SELECT, description: true },
    orderBy: { name: "asc" },
  });
  const roles = rows
    .map((row): AccountRoleOption => {
      const snapshot = roleSnapshotOf(row);
      return {
        id: row.id,
        name: row.name,
        description: row.description,
        countLabel: `${snapshot.permissions.length} of ${ALL_PERMISSIONS.length} permissions`,
        isOwner: row.id === OWNER_ROLE_ID,
        blockedReason: roleBlockedFor(actor, snapshot) ? ABOVE_YOUR_ACCESS : null,
      };
    })
    .sort((a, b) => Number(b.isOwner) - Number(a.isOwner));
  const preselected = roles.find((role) => role.id === roleId && role.blockedReason === null);
  return {
    roles,
    canAssignRole,
    canCreateRole: can(staff.access, "roles.manage"),
    preselectedRoleId: preselected?.id ?? null,
  };
}

// ───────────────────────────── Role members ─────────────────────────────

export interface RoleMemberDTO {
  id: string;
  name: string;
  email: string;
  status: AccountStatus;
  assignedAt: string;
  /** Null when the migration or a script assigned it, or that account is gone. */
  assignedBy: { id: string; name: string } | null;
  /** "Remove from role": hidden without users.assign_role or on a read-only panel. */
  remove: UserActionState;
}

export interface RoleMembersData {
  roleId: string;
  roleName: string;
  count: number;
  /** Null without users.view: the panel shows the count alone. */
  members: RoleMemberDTO[] | null;
  /** Names link to the account sheets (users.view). */
  canOpenAccounts: boolean;
  /** "Add member" shows (users.assign_role, and the role sits below the actor). */
  canAddMembers: boolean;
  /** Why members cannot be added or removed here, when the actor holds users.assign_role. */
  readOnlyReason: string | null;
}

/**
 * Whether the actor may give this role to accounts and take it away here: never for the Owner role
 * unless they are an Owner, never for a role that does not sit strictly below them (their own
 * included). Null when they may; else the reason.
 */
function membersReadOnlyReason(actor: ActorAccess, role: RoleSnapshot): string | null {
  const reason = roleBlockedFor(actor, role);
  if (!reason) return null;
  return reason === "owner_only" ? DENY_MESSAGES.owner_only : "This role's access is not below yours, so its members are managed by someone above you.";
}

/**
 * The members panel of a role's sheet. It is a widget on that page: it never refuses, it shows less
 * (the count alone without users.view, no controls without users.assign_role) and returns null for
 * anyone who may not see roles at all, or for an unknown role.
 */
export async function getRoleMembers(roleId: string): Promise<RoleMembersData | null> {
  const staff = await getCurrentStaff();
  if (!staff || staff.access.mustChangePassword || !can(staff.access, "roles.view")) return null;
  await io();
  const role = await db.staffRole.findUnique({ where: { id: roleId }, select: ROLE_ACCESS_SELECT });
  if (!role) return null;

  const actor = actorAccessOf(staff);
  const snapshot = roleSnapshotOf(role);
  const canAssign = can(staff.access, "users.assign_role");
  const readOnlyReason = canAssign ? membersReadOnlyReason(actor, snapshot) : null;
  const canManage = canAssign && readOnlyReason === null;
  const canOpenAccounts = can(staff.access, "users.view");
  const base = { roleId: role.id, roleName: role.name, canOpenAccounts, canAddMembers: canManage, readOnlyReason };

  if (!canOpenAccounts) {
    const count = await db.staffMember.count({ where: { roleId } });
    return { ...base, count, members: null };
  }

  const rows = await db.user.findMany({
    where: { staffMembership: { is: { roleId } } },
    select: ACCOUNT_ACCESS_SELECT,
    orderBy: [{ firstName: "asc" }, { lastName: "asc" }, { id: "asc" }],
  });
  const assignerIds = [...new Set(rows.flatMap((row) => (row.staffMembership?.assignedById ? [row.staffMembership.assignedById] : [])))];
  const assigners = await db.user.findMany({
    where: { id: { in: assignerIds } },
    select: { id: true, firstName: true, lastName: true },
  });
  const assignerNames = new Map(assigners.map((assigner) => [assigner.id, personName(assigner)]));

  const members = rows.map((row): RoleMemberDTO => {
    const membership = row.staffMembership;
    const assignedById = membership?.assignedById ?? null;
    const assignerName = assignedById ? assignerNames.get(assignedById) : undefined;
    return {
      id: row.id,
      name: personName(row),
      email: row.email,
      status: accountStatus(row),
      assignedAt: (membership?.assignedAt ?? new Date(0)).toISOString(),
      assignedBy: assignedById && assignerName ? { id: assignedById, name: assignerName } : null,
      remove: canManage ? removalState(actor, row) : "hidden",
    };
  });
  return { ...base, count: members.length, members };
}

/** "Remove from role" for one member: the rules of a change to no staff role. */
function removalState(actor: ActorAccess, row: Parameters<typeof targetAccountOf>[0]): UserActionState {
  const verdict = checkRoleAssignment(actor, targetAccountOf(row), null);
  if (!verdict.ok) return { enabled: false, reason: DENY_MESSAGES[verdict.reason] };
  return { enabled: true, stepUp: requiresStepUp({ kind: "change_role", from: heldRoleOf(row), to: null }) };
}

/** An account the role sheet's "Add member" search found. */
export interface RoleCandidateDTO {
  id: string;
  name: string;
  email: string;
  status: AccountStatus;
  /** The role the account holds now; null for a customer. Posted back as `expectedRoleId`. */
  currentRole: { id: string; name: string } | null;
  /** Giving it this role asks for the actor's password. */
  stepUp: boolean;
  /** Giving it this role takes keys away, which signs it out everywhere. */
  endsSessions: boolean;
}

/**
 * Accounts that could be given `roleId`, found by name or email: never the actor, never the role's
 * members, never an account the actor may not act on (an Owner, for a non-Owner; staff whose access is
 * not below theirs). A few at most: this finds someone, it does not list everyone. Called by the
 * search action after its own `authorize("users.assign_role")`.
 */
export async function searchRoleCandidates(
  actor: ActorAccess,
  roleId: string,
  q: string,
): Promise<ActionResult<RoleCandidateDTO[]>> {
  const roleRow = await db.staffRole.findUnique({ where: { id: roleId }, select: ROLE_ACCESS_SELECT });
  if (!roleRow) return fail("NOT_FOUND", "This role no longer exists. Reload the page.");
  const role = roleSnapshotOf(roleRow);
  const readOnly = membersReadOnlyReason(actor, role);
  if (readOnly) return fail("FORBIDDEN", readOnly);

  const rows = await db.user.findMany({
    where: {
      AND: [...searchWhere(q), { id: { not: actor.userId } }, { NOT: { staffMembership: { is: { roleId } } } }],
    },
    select: ACCOUNT_ACCESS_SELECT,
    orderBy: [{ firstName: "asc" }, { lastName: "asc" }, { id: "asc" }],
    take: CANDIDATE_SCAN_LIMIT,
  });
  const candidates = rows
    .filter((row) => checkRoleAssignment(actor, targetAccountOf(row), role).ok)
    .slice(0, CANDIDATE_RESULT_LIMIT)
    .map((row): RoleCandidateDTO => {
      const held = heldRoleOf(row);
      const target = targetAccountOf(row);
      return {
        id: row.id,
        name: personName(row),
        email: row.email,
        status: accountStatus(row),
        currentRole: held ? { id: held.id, name: held.name } : null,
        stepUp: requiresStepUp({ kind: "change_role", from: held, to: role }),
        endsSessions: target.permissions.some((key) => !role.permissions.includes(key)),
      };
    });
  return ok(candidates);
}
