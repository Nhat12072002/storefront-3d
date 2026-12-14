/**
 * The admin's audit log: the URL state of the access event list (search, filters, pages) and how its
 * dates are read. Pure, so the page, the filter bar, the service and the tests parse the same way.
 *
 * Dates are calendar days in UTC, like every date the admin prints: "from" starts at the first
 * instant of its day and "to" ends at the last instant of its own, so a single day is from = to.
 */
import { z } from "zod";

import { defineAdminList } from "@/components/admin/kit/list-query";
import { routes } from "@/config/routes";
import {
  ACCESS_EVENT_ACTIONS,
  ACCESS_EVENT_OUTCOMES,
  type AccessEventAction,
  type AccessTargetType,
} from "@/domain/access/events";

/** The log's one page size: a long page reads quicker than many short ones when tracing a change. */
export const AUDIT_PAGE_SIZE = 50;

export type AuditFilterAction = Exclude<AccessEventAction, "access.refused">;

/**
 * What the action filter offers: every recorded action but the refusal itself. A refused attempt is
 * found through the action it tried (the filter matches both), and the outcome filter keeps one or
 * the other, so "Account role changed" with "Refused" lists the refused role changes.
 */
export const AUDIT_FILTER_ACTIONS: readonly AuditFilterAction[] = ACCESS_EVENT_ACTIONS.filter(
  (action): action is AuditFilterAction => action !== "access.refused",
);

/** The target filter's values, as the URL spells them. */
export const AUDIT_TARGETS = ["accounts", "roles", "exports"] as const;
export type AuditTarget = (typeof AUDIT_TARGETS)[number];

/** What each target value finds in `AccessEvent.targetType`. */
export const AUDIT_TARGET_TYPES: Readonly<Record<AuditTarget, AccessTargetType>> = {
  accounts: "user",
  roles: "role",
  exports: "export",
};

/** A calendar day, "2026-12-14". A day that does not exist ("2026-02-30") is no filter. */
const auditDay = z.iso.date();

/** Every recorded access change, newest first. Search, filters and pages all run in the database. */
export const AUDIT_LIST = defineAdminList({
  path: routes.adminAudit(),
  sorts: { when: "desc" },
  defaultSort: "when",
  pageSizes: [AUDIT_PAGE_SIZE],
  filters: {
    action: z.enum(AUDIT_FILTER_ACTIONS),
    outcome: z.enum(ACCESS_EVENT_OUTCOMES),
    target: z.enum(AUDIT_TARGETS),
    from: auditDay,
    to: auditDay,
  },
});
export type AuditListQuery = ReturnType<typeof AUDIT_LIST.parse>;
export type AuditListFilters = AuditListQuery["filters"];

export const AUDIT_DATE_ORDER_MESSAGE = "Choose a “To” date on or after the “From” date";

/**
 * The check the list's own parsing cannot make: each date is valid alone, but together they may be
 * the wrong way round. Worded for the "To" field, which is where the bar shows it.
 */
export const auditDateRangeSchema = z
  .object({ from: auditDay.optional(), to: auditDay.optional() })
  .refine(({ from, to }) => from === undefined || to === undefined || from <= to, {
    path: ["to"],
    message: AUDIT_DATE_ORDER_MESSAGE,
  });

/** The range's error, or null when it is fine (either end may be left open). */
export function auditDateRangeError(filters: Pick<AuditListFilters, "from" | "to">): string | null {
  const result = auditDateRangeSchema.safeParse({ from: filters.from, to: filters.to });
  return result.success ? null : (result.error.issues[0]?.message ?? AUDIT_DATE_ORDER_MESSAGE);
}

export interface AuditDateBounds {
  /** The first instant of the "from" day, UTC. */
  gte?: Date;
  /** The last instant of the "to" day, UTC (timestamps keep milliseconds). */
  lte?: Date;
}

/** The instants the range covers, or undefined when neither end is set. A reversed range covers none. */
export function auditDateBounds(filters: Pick<AuditListFilters, "from" | "to">): AuditDateBounds | undefined {
  if (!filters.from && !filters.to) return undefined;
  return {
    gte: filters.from ? new Date(`${filters.from}T00:00:00.000Z`) : undefined,
    lte: filters.to ? new Date(`${filters.to}T23:59:59.999Z`) : undefined,
  };
}
