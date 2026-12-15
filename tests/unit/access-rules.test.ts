import { describe, expect, it } from "vitest";

import { ALL_PERMISSIONS, closePermissions, type Permission } from "@/domain/access/permissions";
import { OWNER_ROLE_ID, PRESET_ROLES } from "@/domain/access/presets";
import {
  USER_ACTION_PERMISSIONS,
  addedPermissions,
  checkAccountAction,
  checkOwnerFloor,
  checkRoleAssignment,
  checkRoleDelete,
  checkRoleSave,
  isStrictlyBelow,
  isSubsetOf,
  requiresStepUp,
  type AccessWrite,
  type ActorAccess,
  type DenyReason,
  type RoleSnapshot,
  type TargetAccount,
  type UserAccountAction,
} from "@/domain/access/rules";

function role(id: string): RoleSnapshot {
  const preset = PRESET_ROLES.find((entry) => entry.id === id);
  if (!preset) throw new Error(`No preset ${id}`);
  const permissions = id === OWNER_ROLE_ID ? ALL_PERMISSIONS : preset.permissions;
  return { id, name: preset.name, permissions };
}

const OWNER_ROLE = role(OWNER_ROLE_ID);
const ADMIN_ROLE = role("role-admin");
const MANAGER_ROLE = role("role-manager");
const SUPPORT_ROLE = role("role-support");
/** A custom role one key short of Admin. */
const DEPUTY_ROLE: RoleSnapshot = {
  id: "clxdeputy",
  name: "Deputy",
  permissions: ALL_PERMISSIONS.filter((key) => key !== "audit.view"),
};

/** A staff account, which the tables use both as the actor and as the target. */
function staff(userId: string, held: RoleSnapshot): ActorAccess & TargetAccount {
  return { userId, roleId: held.id, isOwner: held.id === OWNER_ROLE_ID, permissions: held.permissions };
}

const OWNER = staff("owner-1", OWNER_ROLE);
const OTHER_OWNER = staff("owner-2", OWNER_ROLE);
const ADMIN = staff("admin-1", ADMIN_ROLE);
const OTHER_ADMIN = staff("admin-2", ADMIN_ROLE);
const MANAGER = staff("manager-1", MANAGER_ROLE);
const OTHER_MANAGER = staff("manager-2", MANAGER_ROLE);
const SUPPORT = staff("support-1", SUPPORT_ROLE);
const CUSTOMER: TargetAccount = { userId: "customer-1", roleId: null, isOwner: false, permissions: [] };

type Expected = DenyReason | "ok";

function outcome(result: { ok: true } | { ok: false; reason: DenyReason }): Expected {
  return result.ok ? "ok" : result.reason;
}

describe("strict subsets", () => {
  it.each([
    [[], ["orders.view"], true],
    [["orders.view"], ["orders.view", "orders.note"], true],
    [["orders.view", "orders.note"], ["orders.note", "orders.view"], false],
    [["orders.refund"], ["orders.view"], false],
    [[], [], false],
  ] as [Permission[], Permission[], boolean][])("%j strictly below %j: %s", (keys, of, expected) => {
    expect(isStrictlyBelow(keys, of)).toBe(expected);
  });

  it("treats equal sets as subsets but not strictly below", () => {
    expect(isSubsetOf(MANAGER_ROLE.permissions, MANAGER_ROLE.permissions)).toBe(true);
    expect(isStrictlyBelow(MANAGER_ROLE.permissions, MANAGER_ROLE.permissions)).toBe(false);
  });

  it("finds added keys after closing both sides", () => {
    expect(addedPermissions(["orders.view"], ["orders.note"])).toEqual(["orders.note"]);
    expect(addedPermissions(["products.create"], ["products.edit"])).toEqual([]);
  });
});

describe("checkAccountAction", () => {
  const ACTIONS: UserAccountAction[] = ["disable", "enable", "reset_password", "sign_out", "delete"];

  it.each([
    ["the actor's own account", OWNER, OWNER, "self"],
    ["an Owner, by an Admin", ADMIN, OWNER, "owner_only"],
    ["an Owner, by a Manager", MANAGER, OWNER, "owner_only"],
    ["a peer Admin (equal sets)", ADMIN, OTHER_ADMIN, "outranked"],
    ["a peer Manager (equal sets)", MANAGER, OTHER_MANAGER, "outranked"],
    ["an Admin, by a Manager", MANAGER, ADMIN, "outranked"],
    ["a Manager, by an Admin", ADMIN, MANAGER, "ok"],
    ["Support, by a Manager", MANAGER, SUPPORT, "ok"],
    ["a customer, by Support", SUPPORT, CUSTOMER, "ok"],
    ["another Owner, by an Owner", OWNER, OTHER_OWNER, "ok"],
  ] as const)("%s: %s", (_label, actor, target, expected) => {
    for (const action of ACTIONS.filter((entry) => entry !== "delete")) {
      expect(outcome(checkAccountAction(actor, target, action))).toBe(expected);
    }
  });

  it("deletes customers only: staff lose their role first", () => {
    expect(outcome(checkAccountAction(OWNER, CUSTOMER, "delete"))).toBe("ok");
    expect(outcome(checkAccountAction(OWNER, SUPPORT, "delete"))).toBe("remove_role_first");
    expect(outcome(checkAccountAction(OWNER, OTHER_OWNER, "delete"))).toBe("remove_role_first");
    expect(outcome(checkAccountAction(ADMIN, OWNER, "delete"))).toBe("owner_only");
    expect(outcome(checkAccountAction(OWNER, OWNER, "delete"))).toBe("self");
  });

  it("maps every account action to its key", () => {
    expect(USER_ACTION_PERMISSIONS).toEqual({
      change_role: "users.assign_role",
      disable: "users.disable",
      enable: "users.disable",
      reset_password: "users.reset_password",
      sign_out: "users.sign_out",
      delete: "users.delete",
    });
  });
});

describe("checkRoleAssignment", () => {
  it.each([
    ["self, even for an Owner", OWNER, OWNER, ADMIN_ROLE, "self"],
    ["Owner to a customer, by an Admin", ADMIN, CUSTOMER, OWNER_ROLE, "owner_only"],
    ["removing an Owner's role, by an Admin", ADMIN, OWNER, null, "owner_only"],
    ["Admin to a customer, by an Admin (equal sets)", ADMIN, CUSTOMER, ADMIN_ROLE, "role_above_you"],
    ["Manager to Support, by a Manager", MANAGER, SUPPORT, MANAGER_ROLE, "role_above_you"],
    ["Support to a peer Admin, by an Admin", ADMIN, OTHER_ADMIN, SUPPORT_ROLE, "outranked"],
    ["Manager to a customer, by an Admin", ADMIN, CUSTOMER, MANAGER_ROLE, "ok"],
    ["a custom role just below Admin, by an Admin", ADMIN, SUPPORT, DEPUTY_ROLE, "ok"],
    ["Support to a customer, by a Manager", MANAGER, CUSTOMER, SUPPORT_ROLE, "ok"],
    ["removing a Manager's role, by an Admin", ADMIN, MANAGER, null, "ok"],
    ["Owner to an Admin, by an Owner", OWNER, ADMIN, OWNER_ROLE, "ok"],
    ["removing another Owner's role, by an Owner", OWNER, OTHER_OWNER, null, "ok"],
  ] as const)("%s: %s", (_label, actor, target, assigned, expected) => {
    expect(outcome(checkRoleAssignment(actor, target, assigned))).toBe(expected);
  });
});

describe("checkRoleSave", () => {
  const withRefund = closePermissions([...SUPPORT_ROLE.permissions, "orders.refund"]);
  const supportWithRefund: RoleSnapshot = { ...SUPPORT_ROLE, permissions: withRefund };

  it.each([
    ["the Owner role, by an Owner", OWNER, OWNER_ROLE, ALL_PERMISSIONS, "owner_role_fixed"],
    ["their own role, by an Admin", ADMIN, ADMIN_ROLE, ["orders.view"], "own_role"],
    ["their own role, by a Manager", MANAGER, MANAGER_ROLE, ["orders.view"], "own_role"],
    ["the Admin role, by an Owner", OWNER, ADMIN_ROLE, ["orders.view"], "ok"],
    ["lifting Manager to every key, by an Admin", ADMIN, MANAGER_ROLE, ALL_PERMISSIONS, "role_above_you"],
    ["a role above them, by a Manager", MANAGER, supportWithRefund, ["orders.view"], "role_above_you"],
    ["Support with a key they lack, by a Manager", MANAGER, SUPPORT_ROLE, withRefund, "role_above_you"],
    ["Support within their keys, by a Manager", MANAGER, SUPPORT_ROLE, ["orders.fulfil"], "ok"],
    ["a new role with every key, by an Admin", ADMIN, null, ALL_PERMISSIONS, "role_above_you"],
    ["a new role one key short, by an Admin", ADMIN, null, DEPUTY_ROLE.permissions, "ok"],
    ["a new role with every key, by an Owner", OWNER, null, ALL_PERMISSIONS, "ok"],
  ] as const)("%s: %s", (_label, actor, saved, next, expected) => {
    expect(outcome(checkRoleSave(actor, saved, next))).toBe(expected);
  });

  it("judges the closed set: products.create brings price and stock", () => {
    const editor = staff("editor-1", role("role-catalog"));
    expect(outcome(checkRoleSave(editor, null, ["products.edit"]))).toBe("ok");
    expect(outcome(checkRoleSave(editor, null, ["products.create"]))).toBe("role_above_you");
  });
});

describe("checkRoleDelete", () => {
  it.each([
    ["the Owner role, by an Owner", OWNER, OWNER_ROLE, 0, "owner_role_fixed"],
    ["their own role", ADMIN, ADMIN_ROLE, 0, "own_role"],
    ["a role at their level", ADMIN, { ...ADMIN_ROLE, id: "clxcopy" }, 0, "role_above_you"],
    ["a role with members", ADMIN, SUPPORT_ROLE, 3, "role_in_use"],
    ["an unused role below them", MANAGER, SUPPORT_ROLE, 0, "ok"],
    ["the Admin role, by an Owner", OWNER, ADMIN_ROLE, 0, "ok"],
  ] as const)("%s: %s", (_label, actor, deleted, members, expected) => {
    expect(outcome(checkRoleDelete(actor, deleted, members))).toBe(expected);
  });
});

describe("checkOwnerFloor", () => {
  it("keeps at least one active Owner", () => {
    expect(outcome(checkOwnerFloor(0))).toBe("last_owner");
    expect(outcome(checkOwnerFloor(1))).toBe("ok");
    expect(outcome(checkOwnerFloor(3))).toBe("ok");
  });
});

describe("requiresStepUp", () => {
  const TRUTH_TABLE: [string, AccessWrite, boolean][] = [
    ["creating a staff account", { kind: "create_account", isStaff: true }, true],
    ["creating a customer account", { kind: "create_account", isStaff: false }, false],
    ["promoting a customer", { kind: "change_role", from: null, to: SUPPORT_ROLE }, true],
    ["moving to a role with any new key", { kind: "change_role", from: SUPPORT_ROLE, to: MANAGER_ROLE }, true],
    ["demoting Manager to Support", { kind: "change_role", from: MANAGER_ROLE, to: SUPPORT_ROLE }, false],
    ["removing a staff role", { kind: "change_role", from: MANAGER_ROLE, to: null }, false],
    ["making someone Owner", { kind: "change_role", from: ADMIN_ROLE, to: OWNER_ROLE }, true],
    ["demoting an Owner", { kind: "change_role", from: OWNER_ROLE, to: ADMIN_ROLE }, true],
    ["removing an Owner's role", { kind: "change_role", from: OWNER_ROLE, to: null }, true],
    ["disabling an Owner", { kind: "disable", targetIsOwner: true }, true],
    ["disabling anyone else", { kind: "disable", targetIsOwner: false }, false],
    ["enabling", { kind: "enable" }, true],
    ["resetting a password", { kind: "reset_password" }, true],
    ["deleting an account", { kind: "delete_account" }, true],
    ["signing out everywhere", { kind: "sign_out" }, false],
    ["creating or duplicating a role", { kind: "create_role" }, false],
    ["saving a role that adds keys", { kind: "save_role", before: ["orders.view"], after: ["orders.note"] }, true],
    ["saving a role that removes keys", { kind: "save_role", before: ["orders.note"], after: ["orders.view"] }, false],
    ["saving a role unchanged", { kind: "save_role", before: ["orders.note"], after: ["orders.note"] }, false],
    ["deleting an unused role", { kind: "delete_role" }, false],
  ];

  it.each(TRUTH_TABLE)("%s: %s", (_label, write, expected) => {
    expect(requiresStepUp(write)).toBe(expected);
  });
});
