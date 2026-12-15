import { describe, expect, it } from "vitest";

import { ACCESS_EVENT_ACTIONS, describeAccessEvent, parseAccessEvent } from "@/domain/access/events";

const LAN = "Lan Tran";

describe("parseAccessEvent", () => {
  it("reads the details the migration writes", () => {
    const details = { from: null, to: { id: "role-owner", name: "Owner" }, via: "migration" };
    expect(parseAccessEvent("user.role_changed", details)).toEqual({ action: "user.role_changed", details });
  });

  it("ignores fields it does not know, and refuses details of the wrong shape", () => {
    expect(parseAccessEvent("user.disabled", { sessionsEnded: 2, extra: true })?.details).toEqual({ sessionsEnded: 2 });
    expect(parseAccessEvent("user.disabled", { sessionsEnded: "two" })).toBeNull();
    expect(parseAccessEvent("user.disabled", null)).toBeNull();
    expect(parseAccessEvent("user.teleported", {})).toBeNull();
  });
});

describe("describeAccessEvent", () => {
  const SUPPORT = { id: "role-support", name: "Support" };
  const MANAGER = { id: "role-manager", name: "Manager" };

  it.each([
    [
      "user.role_changed",
      { from: SUPPORT, to: MANAGER, via: "admin", sessionsEnded: 0 },
      "Changed Lan Tran's role from Support to Manager",
    ],
    [
      "user.role_changed",
      { from: null, to: { id: "role-owner", name: "Owner" }, via: "migration" },
      "Gave Lan Tran the Owner role",
    ],
    [
      "user.role_changed",
      { from: MANAGER, to: null, via: "break-glass", sessionsEnded: 1 },
      "Removed Lan Tran's Manager role from the command line",
    ],
    [
      "user.created",
      { roleId: "role-support", roleName: "Support", passwordMode: "generate" },
      "Created Lan Tran's account as Support",
    ],
    ["user.created", { roleId: null, roleName: null, passwordMode: "type" }, "Created Lan Tran's customer account"],
    ["user.disabled", { sessionsEnded: 3 }, "Disabled sign-in for Lan Tran"],
    ["user.password_reset", { mode: "generate", via: "admin" }, "Reset Lan Tran's password"],
    ["data.exported", { kind: "newsletter", rows: 1, filters: {} }, "Exported 1 newsletter subscriber"],
    ["data.exported", { kind: "newsletter", rows: 240, filters: { q: "a" } }, "Exported 240 newsletter subscribers"],
    [
      "access.refused",
      { attempted: "user.role_changed", reason: "role_above_you", roleName: "Admin" },
      "Refused: tried to assign Admin to Lan Tran (above their access)",
    ],
    [
      "access.refused",
      { attempted: "user.password_reset", reason: "wrong_password" },
      "Refused: tried to reset Lan Tran's password (wrong password)",
    ],
  ])("%s %j", (action, details, expected) => {
    expect(describeAccessEvent({ action, targetName: LAN, details })).toBe(expected);
  });

  it("describes role saves by what changed", () => {
    const base = { descriptionChanged: false, version: 4, members: 2 };
    const say = (details: object) => describeAccessEvent({ action: "role.updated", targetName: "Support", details });
    expect(say({ ...base, added: ["orders.cancel"], removed: [] })).toBe(
      "Changed the Support role's permissions: 1 added",
    );
    expect(say({ ...base, added: [], removed: [] })).toBe("Changed the Support role");
    expect(say({ ...base, name: { from: "Support", to: "Care" }, added: [], removed: ["orders.note"] })).toBe(
      "Renamed the Support role to Care, permissions 1 removed",
    );
  });

  it("still says what happened when the details no longer parse", () => {
    for (const action of ACCESS_EVENT_ACTIONS) {
      expect(describeAccessEvent({ action, targetName: LAN, details: "corrupt" })).toBeTruthy();
    }
    const unreadable = describeAccessEvent({ action: "user.role_changed", targetName: LAN, details: 7 });
    expect(unreadable).toBe("Changed Lan Tran's role");
    const unknown = describeAccessEvent({ action: "user.teleported", targetName: null, details: {} });
    expect(unknown).toBe("Recorded an access change");
  });
});
