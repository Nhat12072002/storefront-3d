import { describe, expect, it } from "vitest";

import {
  planDashboard,
  visibleWorkLines,
  WORK_WAITING_ACCESS,
  WORK_WAITING_LINES,
  type DashboardPanelKey,
  type WorkWaitingLine,
} from "@/components/admin/dashboard/panels";
import { closePermissions, effectivePermissions, OWNER_ROLE_ID, type Permission } from "@/domain/access/permissions";
import { PRESET_ROLES } from "@/domain/access/presets";
import type { StaffAccess } from "@/types/access";

/**
 * The overview's plan (src/components/admin/dashboard/panels.ts): which panels a role sees, numbered
 * by what shows, and which of them pair up from xl. A gap in the numbers would tell a role that a
 * panel was left out, so every plan must count 1, 2, 3 ... whatever it holds.
 */

function presetAccess(roleId: string): StaffAccess {
  const preset = PRESET_ROLES.find((role) => role.id === roleId);
  if (!preset) throw new Error(`No preset role ${roleId}`);
  return {
    roleId,
    roleName: preset.name,
    isOwner: roleId === OWNER_ROLE_ID,
    permissions: effectivePermissions(roleId, preset.permissions),
    mustChangePassword: false,
  };
}

function customAccess(keys: readonly Permission[]): StaffAccess {
  return { roleId: "role-custom", roleName: "Custom", isOwner: false, permissions: closePermissions(keys), mustChangePassword: false };
}

/** The plan as "key:index" with "|" after the panels that share a row: "best-sellers:3|". */
function layout(access: StaffAccess): string[] {
  return planDashboard(access).panels.map(({ key, index, isHalf }) => `${key}:${index}${isHalf ? "|" : ""}`);
}

const EVERY_PANEL = [
  "sales:1",
  "daily-revenue:2",
  "best-sellers:3|",
  "work-waiting:4|",
  "recent-orders:5",
  "your-access:6",
];

describe("planDashboard", () => {
  it.each([
    [OWNER_ROLE_ID, EVERY_PANEL],
    ["role-admin", EVERY_PANEL],
    ["role-manager", EVERY_PANEL],
    ["role-viewer", EVERY_PANEL],
    // Products only: the stock lines of the queue, set beside the role's own access.
    ["role-catalog", ["work-waiting:1|", "your-access:2|"]],
    ["role-warehouse", ["work-waiting:1", "recent-orders:2", "your-access:3"]],
    ["role-support", ["work-waiting:1", "recent-orders:2", "your-access:3"]],
  ])("plans what %s sees, numbered without gaps", (roleId, expected) => {
    const access = presetAccess(roleId);
    expect(layout(access)).toEqual(expected);
    expect(planDashboard(access).hasFigures).toBe(true);
  });

  it("numbers every plan 1 to n, whatever panels it holds", () => {
    const roles: Permission[][] = [[], ["reports.view"], ["orders.view"], ["messages.view", "audit.view"], ["products.view", "reports.view"]];
    for (const keys of roles) {
      const { panels } = planDashboard(customAccess(keys));
      expect(panels.map((panel) => panel.index)).toEqual(panels.map((_, position) => position + 1));
    }
  });

  it("shows only the role's own access when it opens no figure", () => {
    for (const keys of [[], ["categories.view"], ["users.view", "roles.view", "audit.view"]] as Permission[][]) {
      const plan = planDashboard(customAccess(keys));
      expect(plan.hasFigures).toBe(false);
      expect(layout(customAccess(keys))).toEqual(["your-access:1"]);
    }
  });

  it("shows the sales parts with reports.view alone, and the recent orders with orders.view alone", () => {
    expect(layout(customAccess(["reports.view"]))).toEqual(["sales:1", "daily-revenue:2", "best-sellers:3|", "your-access:4|"]);
    expect(layout(customAccess(["orders.view"]))).toEqual(["work-waiting:1", "recent-orders:2", "your-access:3"]);
  });

  it("puts the work waiting in for any one of the lists it counts", () => {
    const keys: Permission[] = ["orders.view", "messages.view", "reviews.view", "products.view"];
    for (const key of keys) {
      const panels: DashboardPanelKey[] = planDashboard(customAccess([key])).panels.map((panel) => panel.key);
      expect(panels).toContain("work-waiting");
    }
    expect(planDashboard(customAccess(["customers.view", "coupons.view"])).panels.map((panel) => panel.key)).toEqual([
      "your-access",
    ]);
  });
});

describe("visibleWorkLines", () => {
  it("gives each line the view key of the list it links to", () => {
    expect(WORK_WAITING_LINES).toHaveLength(6);
    for (const line of WORK_WAITING_LINES) expect(WORK_WAITING_ACCESS[line]).toMatch(/\.view$/);
  });

  it.each([
    [OWNER_ROLE_ID, WORK_WAITING_LINES],
    ["role-viewer", WORK_WAITING_LINES],
    ["role-catalog", ["productsLowOnStock", "productsSoldOut"]],
    ["role-warehouse", ["ordersToPack", "ordersBeingPacked", "productsLowOnStock", "productsSoldOut"]],
    ["role-support", ["ordersToPack", "ordersBeingPacked", "newMessages", "reviewsPending"]],
  ] as [string, readonly WorkWaitingLine[]][])("lists what %s may count, in queue order", (roleId, lines) => {
    expect(visibleWorkLines(presetAccess(roleId))).toEqual(lines);
  });
});
