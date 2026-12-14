import "server-only";

import { io } from "next/cache";

import {
  AREA_LABELS,
  AREA_PERMISSIONS,
  DENY_MESSAGES,
  OWNER_ROLE_ID,
  PERMISSIONS,
  PERMISSION_AREAS,
  PRESET_ROLE_IDS,
  can,
  checkRoleDelete,
  checkRoleSave,
  effectivePermissions,
  isPresetRoleId,
  missingAbility,
  roleNameKey,
  type ActorAccess,
  type Permission,
  type PermissionArea,
  type RoleSnapshot,
  type Sensitivity,
} from "@/domain/access";
import type { Prisma } from "@/generated/prisma/client";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { padFigure } from "@/lib/utils";
import { copyRoleName } from "@/lib/validation/admin/roles";
import type { AccessRequirement, StaffAccess, StaffRoleDetailDTO, StaffRoleSummaryDTO, StaffSession } from "@/types/access";

import { actorAccessOf, personName } from "./accounts";

/**
 * The roles area's reads: the list, the comparison grid, one role's sheet, and what a new role
 * starts from. Each one checks its own permission first (roles.view to look, roles.manage for a new
 * role) and then leaves the prerender (`io`): roles are request data, and what the sheet lets the
 * actor change depends on who asks, so nothing here goes into a shared cache entry.
 *
 * What the sheet lets the actor change comes from src/domain/access/rules.ts, the same rules
 * ./roles-write.ts applies inside the lock: a sheet offered as editable is one the save would accept,
 * and a read-only one carries the reason the save would give. The actor's own key set never leaves
 * the server as such: the editor gets the keys it may tick, and whether the result must stay below.
 */

async function beginRead(requirement: AccessRequirement): Promise<StaffSession> {
  const staff = await requirePermission(requirement);
  await io();
  return staff;
}

/** The note on the Owner role's sheet, for everyone. */
export const OWNER_ROLE_FIXED_NOTE = "Every permission, now and later. This role cannot be changed.";

const ROLE_SELECT = {
  id: true,
  name: true,
  description: true,
  permissions: true,
  version: true,
  updatedAt: true,
  _count: { select: { members: true } },
} satisfies Prisma.StaffRoleSelect;

type RoleRow = Prisma.StaffRoleGetPayload<{ select: typeof ROLE_SELECT }>;

function roleMark(roleId: string): StaffRoleSummaryDTO["mark"] {
  if (roleId === OWNER_ROLE_ID) return "fixed";
  return isPresetRoleId(roleId) ? "preset" : null;
}

function toSummary(row: RoleRow): StaffRoleSummaryDTO {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    mark: roleMark(row.id),
    permissions: effectivePermissions(row.id, row.permissions),
    memberCount: row._count.members,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function snapshotOf(role: { id: string; name: string; permissions: readonly Permission[] }): RoleSnapshot {
  return { id: role.id, name: role.name, permissions: role.permissions };
}

const PRESET_ORDER = new Map(PRESET_ROLE_IDS.map((id, index) => [id, index]));

/** The presets in their own order (from every key down), then the roles made here by name. */
function byListOrder(a: { id: string; name: string }, b: { id: string; name: string }): number {
  const presetA = PRESET_ORDER.get(a.id);
  const presetB = PRESET_ORDER.get(b.id);
  if (presetA !== undefined || presetB !== undefined) return (presetA ?? Infinity) - (presetB ?? Infinity);
  return a.name.localeCompare(b.name, "en", { sensitivity: "base" }) || (a.id < b.id ? -1 : 1);
}

async function readRoles(): Promise<StaffRoleSummaryDTO[]> {
  const rows = await db.staffRole.findMany({ select: ROLE_SELECT });
  return rows.map(toSummary).sort(byListOrder);
}

// ───────────────────────────── List ─────────────────────────────

/** Every role with its effective keys and member count, presets first (`roles.view`). */
export async function listStaffRoles(): Promise<StaffRoleSummaryDTO[]> {
  await beginRead("roles.view");
  return readRoles();
}

/** One row of the comparison grid: a key, and which roles hold it, in the order of `roles`. */
export interface RoleComparisonKey {
  key: Permission;
  label: string;
  sensitivity: readonly Sensitivity[];
  heldBy: boolean[];
}

export interface RoleComparisonArea {
  area: PermissionArea;
  /** "03". */
  number: string;
  label: string;
  keys: RoleComparisonKey[];
}

export interface RoleComparison {
  roles: { id: string; name: string; mark: StaffRoleSummaryDTO["mark"]; count: number }[];
  areas: RoleComparisonArea[];
}

/** Every key, area by area, against every role (`roles.view`): the grid under the list. Read-only. */
export async function getRoleComparison(): Promise<RoleComparison> {
  await beginRead("roles.view");
  const roles = await readRoles();
  const held = roles.map((role) => new Set(role.permissions));
  return {
    roles: roles.map((role) => ({ id: role.id, name: role.name, mark: role.mark, count: role.permissions.length })),
    areas: PERMISSION_AREAS.map((area, index) => ({
      area,
      number: padFigure(index + 1),
      label: AREA_LABELS[area],
      keys: AREA_PERMISSIONS[area].map((key) => ({
        key,
        label: PERMISSIONS[key].label,
        sensitivity: PERMISSIONS[key].sensitivity,
        heldBy: held.map((keys) => keys.has(key)),
      })),
    })),
  };
}

// ───────────────────────────── Sheet ─────────────────────────────

/** What the editor needs to know about the actor: plain keys and a flag, never the access itself. */
export interface RoleEditorFacts {
  /** The keys the actor holds: the editor disables the others with "Not in your own access". */
  grantable: Permission[];
  /** True unless the actor is an Owner: the role must end strictly below their own access. */
  mustStayBelow: boolean;
}

/** How the sheet offers Delete: hidden without roles.manage or for the Owner role, else with the rules' verdict. */
export type RoleDeleteState = "hidden" | { enabled: true } | { enabled: false; reason: string };

export interface RoleSheetData {
  role: StaffRoleDetailDTO;
  /** The editor's facts when the actor may change this role; null on a read-only sheet. */
  editor: RoleEditorFacts | null;
  /** "Duplicate" shows (roles.manage). */
  canDuplicate: boolean;
  delete: RoleDeleteState;
}

function editorFactsOf(access: StaffAccess): RoleEditorFacts {
  return { grantable: [...access.permissions], mustStayBelow: !access.isOwner };
}

/** "View only. Your role, Viewer, can't create or change roles." */
function viewOnlyWithoutManage(access: StaffAccess): string {
  return `View only. Your role, ${access.roleName}, can't ${missingAbility(access, "roles.manage")}.`;
}

/** Why the actor may not change the role, or null when they may. The Owner role is fixed for everyone. */
function readOnlyReasonFor(access: StaffAccess, actor: ActorAccess, role: RoleSnapshot): string | null {
  if (role.id === OWNER_ROLE_ID) return OWNER_ROLE_FIXED_NOTE;
  if (!can(access, "roles.manage")) return viewOnlyWithoutManage(access);
  const verdict = checkRoleSave(actor, role, role.permissions);
  return verdict.ok ? null : `View only. ${DENY_MESSAGES[verdict.reason]}`;
}

function deleteStateFor(access: StaffAccess, actor: ActorAccess, role: RoleSnapshot, memberCount: number): RoleDeleteState {
  if (role.id === OWNER_ROLE_ID || !can(access, "roles.manage")) return "hidden";
  const verdict = checkRoleDelete(actor, role, memberCount);
  return verdict.ok ? { enabled: true } : { enabled: false, reason: DENY_MESSAGES[verdict.reason] };
}

async function readMembers(roleId: string): Promise<StaffRoleDetailDTO["members"]> {
  const rows = await db.user.findMany({
    where: { staffMembership: { is: { roleId } } },
    select: { id: true, firstName: true, lastName: true, email: true },
    orderBy: [{ firstName: "asc" }, { lastName: "asc" }, { id: "asc" }],
  });
  return rows.map((row) => ({ id: row.id, name: personName(row), email: row.email }));
}

/**
 * One role's sheet (`roles.view`), or null for an unknown id. Says whether the actor may change it
 * (not without roles.manage, not their own role, not one at or above their access, never Owner) and
 * delete it (the same, and only without members). Member names come only with users.view.
 */
export async function getStaffRole(roleId: string): Promise<RoleSheetData | null> {
  const staff = await beginRead("roles.view");
  const row = await db.staffRole.findUnique({ where: { id: roleId }, select: ROLE_SELECT });
  if (!row) return null;

  const summary = toSummary(row);
  const actor = actorAccessOf(staff);
  const snapshot = snapshotOf(summary);
  const readOnlyReason = readOnlyReasonFor(staff.access, actor, snapshot);
  const deleteState = deleteStateFor(staff.access, actor, snapshot, summary.memberCount);
  return {
    role: {
      ...summary,
      version: row.version,
      members: can(staff.access, "users.view") ? await readMembers(row.id) : null,
      readOnlyReason,
      deleteBlockedReason: typeof deleteState === "object" && !deleteState.enabled ? deleteState.reason : null,
    },
    editor: readOnlyReason === null ? editorFactsOf(staff.access) : null,
    canDuplicate: can(staff.access, "roles.manage"),
    delete: deleteState,
  };
}

// ───────────────────────────── New role ─────────────────────────────

/** What a new role starts from: blank, or a copy of another role ("Duplicate"). */
export interface RoleDraft {
  name: string;
  description: string;
  /** Closed; only keys the actor holds. */
  permissions: Permission[];
  /** The role it copies, recorded with the new one; null for a blank role or an unknown source. */
  from: { id: string; name: string } | null;
  /** Labels of the source's keys the actor lacks, which the copy leaves out. */
  leftOut: string[];
  editor: RoleEditorFacts;
}

/** Tries before giving up on a free copy name: then the actor renames it, and the save says why. */
const COPY_NAME_ATTEMPTS = 20;

/** "Copy of Support", or "Copy of Support 2" when that name is taken. */
async function freeCopyName(sourceName: string): Promise<string> {
  const candidates = Array.from({ length: COPY_NAME_ATTEMPTS }, (_, index) => copyRoleName(sourceName, index + 1));
  const taken = await db.staffRole.findMany({
    where: { nameKey: { in: candidates.map(roleNameKey) } },
    select: { nameKey: true },
  });
  const takenKeys = new Set(taken.map((role) => role.nameKey));
  return candidates.find((candidate) => !takenKeys.has(roleNameKey(candidate))) ?? candidates[0] ?? "";
}

/**
 * The new-role form's start (`roles.manage`): blank, or a copy of `fromRoleId` named "Copy of …"
 * with its description and the keys the actor may grant. Keys of the source the actor lacks are left
 * out and named, so the copy can be saved; an unknown source gives a blank role.
 */
export async function getRoleDraft(fromRoleId: string | null): Promise<RoleDraft> {
  const staff = await beginRead("roles.manage");
  const editor = editorFactsOf(staff.access);
  const blank: RoleDraft = { name: "", description: "", permissions: [], from: null, leftOut: [], editor };
  if (!fromRoleId) return blank;

  const source = await db.staffRole.findUnique({
    where: { id: fromRoleId },
    select: { id: true, name: true, description: true, permissions: true },
  });
  if (!source) return blank;
  const grantable = new Set(editor.grantable);
  const keys = effectivePermissions(source.id, source.permissions);
  return {
    name: await freeCopyName(source.name),
    description: source.description,
    permissions: keys.filter((key) => grantable.has(key)),
    from: { id: source.id, name: source.name },
    leftOut: keys.filter((key) => !grantable.has(key)).map((key) => PERMISSIONS[key].label),
    editor,
  };
}
