/**
 * Which parts of the overview a role sees, in what order, with which number, and which of them sit
 * side by side. Pure: the overview's body plans its panels here after reading the session, and the
 * dashboard services read WORK_WAITING_ACCESS to leave out the counts a role may not see, so the
 * page and the data agree on one rule.
 *
 * Numbers follow what shows (index + 1): a role that sees three panels reads 01, 02, 03 and never a
 * gap that would tell it a panel was left out.
 */
import { can } from "@/domain/access/can";
import type { AccessRequirement, Permission, StaffAccess } from "@/types/access";

export type WorkWaitingLine =
  | "ordersToPack"
  | "ordersBeingPacked"
  | "newMessages"
  | "reviewsPending"
  | "productsLowOnStock"
  | "productsSoldOut";

/**
 * Each line of "Waiting now" counts the records of one filtered list and links to it, so it needs
 * that list's view key: a count is as much the area's data as the list is.
 */
export const WORK_WAITING_ACCESS: Readonly<Record<WorkWaitingLine, Permission>> = {
  ordersToPack: "orders.view",
  ordersBeingPacked: "orders.view",
  newMessages: "messages.view",
  reviewsPending: "reviews.view",
  productsLowOnStock: "products.view",
  productsSoldOut: "products.view",
};

/** The lines in the order the queue lists them. */
export const WORK_WAITING_LINES = Object.keys(WORK_WAITING_ACCESS) as WorkWaitingLine[];

/** The lines of "Waiting now" this access may see, in queue order. */
export function visibleWorkLines(access: StaffAccess): WorkWaitingLine[] {
  return WORK_WAITING_LINES.filter((line) => can(access, WORK_WAITING_ACCESS[line]));
}

export type DashboardPanelKey =
  | "sales"
  | "daily-revenue"
  | "best-sellers"
  | "work-waiting"
  | "recent-orders"
  | "your-access";

/** In the order the overview shows them: the period's sales first, the reader's own access last. */
const PANEL_ACCESS: ReadonlyArray<{ key: DashboardPanelKey; access: AccessRequirement }> = [
  { key: "sales", access: "reports.view" },
  { key: "daily-revenue", access: "reports.view" },
  { key: "best-sellers", access: "reports.view" },
  { key: "work-waiting", access: { anyOf: [...new Set(Object.values(WORK_WAITING_ACCESS))] } },
  { key: "recent-orders", access: "orders.view" },
  { key: "your-access", access: "staff" },
];

/** Panels narrow enough to share a row from xl, when two of them follow each other. */
const HALF_WIDTH_PANELS: ReadonlySet<DashboardPanelKey> = new Set(["best-sellers", "work-waiting", "your-access"]);

export interface DashboardPanelPlan {
  key: DashboardPanelKey;
  /** From 1, without gaps: printed "01". */
  index: number;
  /** Shares its row with the panel beside it from xl; a half panel without a partner runs full width. */
  isHalf: boolean;
}

export interface DashboardPlan {
  panels: DashboardPanelPlan[];
  /** False when the role opens no figure at all, and only its own access shows. */
  hasFigures: boolean;
}

/** Positions of half-width panels that have a half-width neighbour, paired left to right. */
function pairedPositions(keys: readonly DashboardPanelKey[]): Set<number> {
  const paired = new Set<number>();
  for (let index = 0; index < keys.length - 1; index += 1) {
    if (HALF_WIDTH_PANELS.has(keys[index]) && HALF_WIDTH_PANELS.has(keys[index + 1])) {
      paired.add(index);
      paired.add(index + 1);
      index += 1;
    }
  }
  return paired;
}

/** The overview's panels for this access: the ones it may see, numbered by what shows. */
export function planDashboard(access: StaffAccess): DashboardPlan {
  const keys = PANEL_ACCESS.filter((panel) => can(access, panel.access)).map((panel) => panel.key);
  const paired = pairedPositions(keys);
  return {
    panels: keys.map((key, position) => ({ key, index: position + 1, isHalf: paired.has(position) })),
    hasFigures: keys.some((key) => key !== "your-access"),
  };
}
