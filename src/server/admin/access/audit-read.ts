import "server-only";

import { io } from "next/cache";

import { auditEventFacts } from "@/components/admin/audit/audit-format";
import { pageWindow, type AdminListResult } from "@/components/admin/kit/list-query";
import { can } from "@/domain/access/can";
import { ACCESS_TARGET_TYPES, describeAccessEvent, parseAccessEvent, type AccessTargetType } from "@/domain/access/events";
import type { Prisma } from "@/generated/prisma/client";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { AUDIT_TARGET_TYPES, auditDateBounds, type AuditListQuery } from "@/lib/validation/admin/audit";
import { isPostgres, textContains } from "@/server/db/dialect";
import type { AccessEventDTO, AccessRequirement, StaffSession } from "@/types/access";

/**
 * Reading the access audit trail (./audit.ts writes it): the audit log's list, searched, filtered and
 * paged in the database, newest first. Request-time: render the callers under <Suspense>. Reading
 * needs audit.view; nothing here, or anywhere, changes or deletes a row (the table's triggers refuse
 * it), and there is no export.
 *
 * A row shows what it recorded: names, emails and the actor's role as they were at the time, never
 * as they are now. Only whether the target still exists is read live, in one query per kind for the
 * whole page, so a deleted account or role is no longer a link.
 */

/** Every read: the permission first, then out of the prerender (the SQLite driver is synchronous). */
async function beginRead(requirement: AccessRequirement): Promise<StaffSession> {
  const staff = await requirePermission(requirement);
  await io();
  return staff;
}

/** Where a row's target may link for the signed-in staff member: the pages their role opens. */
export interface AuditLinks {
  /** An account opens its sheet under Users: users.view. */
  accounts: boolean;
  /** A role opens its sheet under Roles: roles.view. */
  roles: boolean;
}

export interface AuditListResult extends AdminListResult<AccessEventDTO> {
  links: AuditLinks;
}

export const ACCESS_EVENT_SELECT = {
  id: true,
  createdAt: true,
  action: true,
  outcome: true,
  actorId: true,
  actorName: true,
  actorEmail: true,
  actorRole: true,
  targetType: true,
  targetId: true,
  targetName: true,
  targetEmail: true,
  details: true,
  ipAddress: true,
} satisfies Prisma.AccessEventSelect;

export type AccessEventRow = Prisma.AccessEventGetPayload<{ select: typeof ACCESS_EVENT_SELECT }>;

/**
 * A string property of the Json column equal to `value`. The two clients spell the property path
 * differently (a JSONPath string on SQLite, a list of keys on PostgreSQL), as in jsonTextContains.
 */
function jsonTextEquals(key: string, value: string): Prisma.JsonFilter {
  const filter = isPostgres ? { path: [key], equals: value } : { path: `$.${key}`, equals: value };
  return filter as unknown as Prisma.JsonFilter;
}

/** The search text anywhere in who acted or what it was about: names and emails as recorded. */
function searchCondition(q: string): Prisma.AccessEventWhereInput {
  const text = textContains(q);
  return { OR: [{ actorName: text }, { actorEmail: text }, { targetName: text }, { targetEmail: text }] };
}

function listWhere({ q, filters }: AuditListQuery): Prisma.AccessEventWhereInput {
  const conditions: Prisma.AccessEventWhereInput[] = [];
  if (q) conditions.push(searchCondition(q));
  if (filters.action) {
    // The action done, or a refused attempt at it: the outcome filter keeps one or the other.
    conditions.push({
      OR: [{ action: filters.action }, { action: "access.refused", details: jsonTextEquals("attempted", filters.action) }],
    });
  }
  return {
    outcome: filters.outcome,
    targetType: filters.target ? AUDIT_TARGET_TYPES[filters.target] : undefined,
    createdAt: auditDateBounds(filters),
    AND: conditions,
  };
}

/** Targets that can be opened: accounts and roles. An export is a moment, not a record. */
type LinkableType = Exclude<AccessTargetType, "export">;

/** Per kind, the ids among a page's targets that still exist. */
type ExistingTargets = Readonly<Record<LinkableType, ReadonlySet<string>>>;

function idsOfType(rows: readonly AccessEventRow[], type: LinkableType): string[] {
  const ids = rows.flatMap((row) => (row.targetType === type && row.targetId ? [row.targetId] : []));
  return [...new Set(ids)];
}

/** Which of `rows`' targets still exist: one query per kind, however many rows the page holds. */
async function readExistingTargets(rows: readonly AccessEventRow[]): Promise<ExistingTargets> {
  const userIds = idsOfType(rows, "user");
  const roleIds = idsOfType(rows, "role");
  const [users, roles] = await Promise.all([
    userIds.length > 0 ? db.user.findMany({ where: { id: { in: userIds } }, select: { id: true } }) : [],
    roleIds.length > 0 ? db.staffRole.findMany({ where: { id: { in: roleIds } }, select: { id: true } }) : [],
  ]);
  return { user: new Set(users.map((user) => user.id)), role: new Set(roles.map((role) => role.id)) };
}

function isTargetType(value: string): value is AccessTargetType {
  return (ACCESS_TARGET_TYPES as readonly string[]).includes(value);
}

function toAccessEventDTO(row: AccessEventRow, existing: ExistingTargets): AccessEventDTO {
  const record = parseAccessEvent(row.action, row.details);
  // Rows outlive the code that wrote them: a target kind this code does not know is never linked.
  const targetType = isTargetType(row.targetType) ? row.targetType : "export";
  return {
    id: row.id,
    createdAt: row.createdAt.toISOString(),
    action: row.action,
    outcome: row.outcome === "refused" ? "refused" : "done",
    summary: describeAccessEvent(row),
    actor: { id: row.actorId, name: row.actorName, email: row.actorEmail, roleName: row.actorRole },
    target: {
      type: targetType,
      id: row.targetId,
      name: row.targetName,
      email: row.targetEmail,
      exists: targetType !== "export" && row.targetId !== null && existing[targetType].has(row.targetId),
    },
    details: record ? auditEventFacts(record) : null,
    ipAddress: row.ipAddress,
  };
}

/**
 * Rows read with ACCESS_EVENT_SELECT as the log shows them. For any list of events (an account's
 * recent changes, say): the caller has checked audit.view.
 */
export async function toAccessEventDTOs(rows: readonly AccessEventRow[]): Promise<AccessEventDTO[]> {
  const existing = await readExistingTargets(rows);
  return rows.map((row) => toAccessEventDTO(row, existing));
}

/**
 * One page of the audit log for `query` (AUDIT_LIST.parse), newest first unless the query turns it
 * round; a page past the end serves the last. A reversed date range finds nothing: the page says why
 * (auditDateRangeError).
 */
export async function listAccessEvents(query: AuditListQuery): Promise<AuditListResult> {
  const staff = await beginRead("audit.view");
  const links: AuditLinks = { accounts: can(staff.access, "users.view"), roles: can(staff.access, "roles.view") };
  const where = listWhere(query);
  const total = await db.accessEvent.count({ where });
  const window = pageWindow(total, query.page, query.perPage);
  const rows =
    total === 0
      ? []
      : await db.accessEvent.findMany({
          where,
          orderBy: [{ createdAt: query.dir }, { id: query.dir }],
          skip: window.skip,
          take: window.take,
          select: ACCESS_EVENT_SELECT,
        });
  return {
    items: await toAccessEventDTOs(rows),
    total,
    page: window.page,
    pageCount: window.pageCount,
    perPage: query.perPage,
    links,
  };
}
