import { describe, expect, it } from "vitest";

import { ALL_PERMISSIONS, OWNER_ROLE_ID } from "@/domain/access/permissions";
import type { Prisma } from "@/generated/prisma/client";
import { Role } from "@/generated/prisma/enums";
import {
  isSessionUsable,
  SESSION_USER_SELECT,
  STAFF_ACCESS_SELECT,
  toSessionUser,
  toStaffAccess,
} from "@/lib/auth/session-user";
import { profileSelect } from "@/server/account/mappers";

/**
 * The pure half of every session read: the one validity rule, the session's user, and the staff
 * access built from the account's role row.
 */

const NOW = Date.parse("2026-12-12T12:00:00.000Z");
const MINUTE_MS = 60 * 1000;

function session(expiresAt: number, disabledAt: Date | null = null) {
  return { expiresAt: new Date(expiresAt), user: { disabledAt } };
}

/** An account row as STAFF_ACCESS_SELECT reads it; null role: a customer. */
function account(role: { id: string; name: string; permissions: Prisma.JsonValue } | null, passwordChangeRequired = false) {
  return { disabledAt: null, passwordChangeRequired, staffMembership: role ? { staffRole: role } : null };
}

describe("isSessionUsable", () => {
  it("accepts an unexpired session of an active account", () => {
    expect(isSessionUsable(session(NOW + MINUTE_MS), NOW)).toBe(true);
  });

  it("refuses a session at or after its expiry", () => {
    expect(isSessionUsable(session(NOW), NOW)).toBe(false);
    expect(isSessionUsable(session(NOW - MINUTE_MS), NOW)).toBe(false);
  });

  it("refuses every session of a disabled account, however fresh", () => {
    expect(isSessionUsable(session(NOW + 30 * 24 * 60 * MINUTE_MS, new Date(NOW - MINUTE_MS)), NOW)).toBe(false);
    // Disabled "from later" is disabled now: the column means "may not sign in" while it is set.
    expect(isSessionUsable(session(NOW + MINUTE_MS, new Date(NOW + MINUTE_MS)), NOW)).toBe(false);
  });
});

describe("toSessionUser", () => {
  it("keeps exactly the session's fields, whatever else the row carries", () => {
    const row = {
      id: "user-1",
      email: "lan@sotto.example",
      firstName: "Lan",
      lastName: "Tran",
      role: Role.CUSTOMER,
      passwordHash: "$2b$12$secret",
      ...account({ id: "role-support", name: "Support", permissions: ["orders.view"] }),
    };
    expect(toSessionUser(row)).toEqual({
      id: "user-1",
      email: "lan@sotto.example",
      firstName: "Lan",
      lastName: "Tran",
      role: Role.CUSTOMER,
    });
  });
});

describe("toStaffAccess", () => {
  it("is null for a customer", () => {
    expect(toStaffAccess(account(null))).toBeNull();
  });

  it("gives the Owner every key, whatever its row stores", () => {
    const access = toStaffAccess(account({ id: OWNER_ROLE_ID, name: "Owner", permissions: [] }));
    expect(access).toEqual({
      roleId: OWNER_ROLE_ID,
      roleName: "Owner",
      isOwner: true,
      permissions: ALL_PERMISSIONS,
      mustChangePassword: false,
    });
  });

  it("closes a role's keys and drops the ones the catalogue no longer has", () => {
    const access = toStaffAccess(
      account({ id: "role-custom", name: "Night shift", permissions: ["orders.fulfil", "orders.teleport", 7] }),
    );
    expect(access).toMatchObject({ roleId: "role-custom", roleName: "Night shift", isOwner: false });
    expect(access?.permissions).toEqual(["orders.fulfil", "orders.view"]);
  });

  it("fails closed on a role whose stored keys are not a list", () => {
    expect(toStaffAccess(account({ id: "role-broken", name: "Broken", permissions: { "orders.view": true } }))?.permissions).toEqual([]);
  });

  it("carries a password change due", () => {
    expect(toStaffAccess(account({ id: "role-viewer", name: "Viewer", permissions: [] }, true))?.mustChangePassword).toBe(true);
  });
});

describe("the selects", () => {
  it("expose the session's five fields and nothing more", () => {
    expect(Object.keys(SESSION_USER_SELECT).sort()).toEqual(["email", "firstName", "id", "lastName", "role"]);
  });

  // The profile goes to the browser whole: an access field there would reach every account page.
  it("keep every access field out of the account profile", () => {
    for (const field of Object.keys(STAFF_ACCESS_SELECT)) expect(profileSelect).not.toHaveProperty(field);
  });
});
