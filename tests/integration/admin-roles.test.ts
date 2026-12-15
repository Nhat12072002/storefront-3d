import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  io: async () => undefined,
}));
vi.mock("next/headers", () => import("./support/request-context"));

import { randomBytes } from "node:crypto";

import { createRoleAction, deleteRoleAction, updateRoleAction } from "@/actions/admin/roles";
import { DataTable, type DataTableColumn } from "@/components/admin/kit";
import { RoleComparisonGrid } from "@/components/admin/roles/role-compare";
import { RoleEditor } from "@/components/admin/roles/role-editor";
import { NewRoleLink, RoleList } from "@/components/admin/roles/role-list";
import { RolePermissionsView } from "@/components/admin/roles/role-permissions";
import { NewRoleForm, RoleSheet } from "@/components/admin/roles/role-sheet";
import {
  ALL_PERMISSIONS,
  DENY_MESSAGES,
  OWNER_ROLE_ID,
  PRESET_ROLE_IDS,
  STALE_ROLE_MESSAGE,
  closePermissions,
  roleNameKey,
  type Permission,
} from "@/domain/access";
import { getCurrentStaff } from "@/lib/auth";
import { hashPassword } from "@/lib/auth/password";
import { staffRoleTag } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { RESERVED_ROLE_NAME_MESSAGE, UNKNOWN_PERMISSION_MESSAGE, roleSheetSchema } from "@/lib/validation/admin/roles";
import { ROLE_NAME_TAKEN_MESSAGE } from "@/server/admin/access/lock";
import { STEP_UP_REQUIRED_MESSAGE, WRONG_STEP_UP_PASSWORD_MESSAGE } from "@/server/admin/access/reauth";
import {
  OWNER_ROLE_FIXED_NOTE,
  getRoleComparison,
  getRoleDraft,
  getStaffRole,
  listStaffRoles,
} from "@/server/admin/access/roles-read";
import { ROLE_UNCHANGED_MESSAGE, createStaffRole, deleteStaffRole, updateStaffRole } from "@/server/admin/access/roles-write";
import type { StaffRoleSummaryDTO } from "@/types/access";
import { IDLE_FORM_STATE, type FormState } from "@/types/action";

import { hasSeededDatabase } from "../setup/test-db";
import { cacheCalls, resetCacheCalls } from "../stubs/next-cache";
import { describeGuardRows, findElements, findElementsWhere, textsOf } from "./support/guard-rows";
import { asAccount, createStaff, destroyStaff, type StaffFixture } from "./support/staff";

/**
 * The admin's roles: the list and the comparison grid, one role's sheet and what it lets the viewer
 * change, and the writes with every rule they keep: unique names (by nameKey) and reserved ones, the
 * Owner role fixed, nobody editing the role they hold, a non-Owner keeping every role they make or
 * change strictly below their own access (a key they lack is refused even when posted), the version a
 * save opened with, step-up when keys are added, no delete while a role has members, and the audit row
 * of each change. Then who may do what. Every role this file makes is named after the run, and every
 * audit assertion reads rows about this run's roles or actors only.
 */

const REDIRECT_TO_ROLE = /^NEXT_REDIRECT;(push|replace);\/admin\/roles\/([A-Za-z0-9_-]+);307;/;
const REDIRECT_TO_NEW_ACCOUNT = /^NEXT_REDIRECT;(push|replace);\/admin\/users\/new\?roleId=([A-Za-z0-9_-]+);307;/;
const OWNER_PASSWORD = "roles-owner-password-1";
const SUPPORT_ROLE_ID = "role-support";

interface RoleFields {
  name: string;
  description?: string;
  permissions: readonly string[];
  version?: number;
  fromRoleId?: string;
  returnTo?: string;
  currentPassword?: string;
}

/** The role sheet as the editor posts it. */
function roleForm(fields: RoleFields): FormData {
  const form = new FormData();
  form.set("name", fields.name);
  form.set("description", fields.description ?? "");
  for (const key of fields.permissions) form.append("permissions", key);
  form.set("version", String(fields.version ?? 0));
  form.set("fromRoleId", fields.fromRoleId ?? "");
  form.set("returnTo", fields.returnTo ?? "");
  form.set("currentPassword", fields.currentPassword ?? "");
  return form;
}

/** The service's input, parsed as the action parses it. */
function roleInput(fields: RoleFields) {
  return roleSheetSchema.parse({
    name: fields.name,
    description: fields.description ?? "",
    permissions: [...fields.permissions],
    version: String(fields.version ?? 0),
    fromRoleId: fields.fromRoleId ?? "",
    returnTo: fields.returnTo ?? "",
    currentPassword: fields.currentPassword ?? "",
  });
}

function digestOf(error: unknown): string {
  const digest = (error as { digest?: unknown }).digest;
  return typeof digest === "string" ? digest : "";
}

describe.skipIf(!hasSeededDatabase)("admin roles", () => {
  const run = randomBytes(3).toString("hex");
  const prefix = `Roles ${run}`;
  const domain = `itest-roles-${run}.example`;
  const named = (label: string) => `${prefix} ${label}`;
  let owner: StaffFixture;
  let customerId = "";

  const asOwner = <T>(work: () => Promise<T>) => asAccount(owner, work);

  /** A role made straight in the database, named after the run. */
  async function makeRole(label: string, keys: readonly Permission[], description = ""): Promise<string> {
    const name = named(label);
    const role = await db.staffRole.create({
      data: { name, nameKey: roleNameKey(name), description, permissions: closePermissions(keys) },
      select: { id: true },
    });
    return role.id;
  }

  const readRole = (roleId: string) =>
    db.staffRole.findUnique({ where: { id: roleId }, select: { name: true, description: true, permissions: true, version: true } });
  const eventsAbout = (roleId: string) =>
    db.accessEvent.findMany({ where: { targetType: "role", targetId: roleId }, orderBy: { createdAt: "asc" } });
  const refusalsBy = (actorId: string) =>
    db.accessEvent.findMany({ where: { actorId, action: "access.refused" }, orderBy: { createdAt: "asc" } });

  /** Create through the action as `actor`; returns the new role's id, read from the redirect. */
  async function createThroughAction(actor: StaffFixture, fields: RoleFields, redirect = REDIRECT_TO_ROLE): Promise<string> {
    try {
      const state = await asAccount(actor, () => createRoleAction(IDLE_FORM_STATE, roleForm(fields)));
      throw new Error(`Expected a redirect, got ${JSON.stringify(state)}`);
    } catch (error) {
      const id = redirect.exec(digestOf(error))?.[2];
      if (!id) throw error;
      return id;
    }
  }

  /** A staff member whose own password is known, for the writes that ask it. */
  async function withPassword(staff: StaffFixture): Promise<StaffFixture> {
    await db.user.update({ where: { id: staff.id }, data: { passwordHash: await hashPassword(OWNER_PASSWORD) } });
    return staff;
  }

  beforeAll(async () => {
    owner = await withPassword(await createStaff(OWNER_ROLE_ID));
    const customer = await db.user.create({
      data: { email: `customer@${domain}`, passwordHash: "not-a-real-hash", firstName: "Test", lastName: "Customer" },
      select: { id: true },
    });
    customerId = customer.id;
  });

  afterAll(async () => {
    const roles = await db.staffRole.findMany({ where: { name: { startsWith: prefix } }, select: { id: true } });
    const roleIds = roles.map((role) => role.id);
    await db.staffMember.deleteMany({ where: { roleId: { in: roleIds } } });
    await db.staffRole.deleteMany({ where: { id: { in: roleIds } } });
    await db.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
    await destroyStaff();
  });

  beforeEach(() => {
    resetCacheCalls();
  });

  describe("the list and the comparison", () => {
    let customRoleId = "";

    beforeAll(async () => {
      customRoleId = await makeRole("Listed", ["orders.fulfil", "reviews.view"]);
      await createStaff(customRoleId);
    });

    it("lists the presets first, from every key down, with their marks, counts and members", async () => {
      const roles = await asOwner(() => listStaffRoles());
      expect(roles.slice(0, PRESET_ROLE_IDS.length).map((role) => role.id)).toEqual(PRESET_ROLE_IDS);
      const byId = new Map(roles.map((role) => [role.id, role]));
      expect(byId.get(OWNER_ROLE_ID)).toMatchObject({ mark: "fixed", permissions: [...ALL_PERMISSIONS] });
      expect(byId.get(SUPPORT_ROLE_ID)?.mark).toBe("preset");
      expect(byId.get(customRoleId)).toMatchObject({
        mark: null,
        name: named("Listed"),
        permissions: ["orders.fulfil", "orders.view", "reviews.view"],
        memberCount: 1,
      });
    });

    it("compares every key, area by area, against every role", async () => {
      const comparison = await asOwner(() => getRoleComparison());
      expect(comparison.areas).toHaveLength(14);
      expect(comparison.areas.flatMap((area) => area.keys)).toHaveLength(ALL_PERMISSIONS.length);
      const column = comparison.roles.findIndex((role) => role.id === customRoleId);
      const ownerColumn = comparison.roles.findIndex((role) => role.id === OWNER_ROLE_ID);
      const held = comparison.areas.flatMap((area) => area.keys.filter((key) => key.heldBy[column]).map((key) => key.key));
      expect(held).toEqual(["orders.view", "orders.fulfil", "reviews.view"]);
      expect(comparison.areas.every((area) => area.keys.every((key) => key.heldBy[ownerColumn]))).toBe(true);
    });

    it("offers Duplicate in the rows and New role in the header only to a role that may make roles", async () => {
      const looker = await createStaff(["roles.view"]);
      const maker = await createStaff(["roles.manage"]);
      const columnsFor = async (staff: StaffFixture) => {
        const tree = await asAccount(staff, () => RoleList());
        const table = findElements(tree, DataTable)[0];
        return (table?.props.columns as DataTableColumn<StaffRoleSummaryDTO>[]).map((column) => column.key);
      };
      expect(await columnsFor(looker)).not.toContain("actions");
      expect(await columnsFor(maker)).toContain("actions");
      expect(await asAccount(looker, () => NewRoleLink())).toBeNull();
      expect(await asAccount(maker, () => NewRoleLink())).not.toBeNull();
      expect(await asAccount(null, () => NewRoleLink())).toBeNull();
      expect(await asAccount(looker, () => RoleComparisonGrid())).not.toBeNull();
    });
  });

  describe("creating and duplicating", () => {
    it("creates a role with its keys closed, opens it, and records it", async () => {
      const roleId = await createThroughAction(owner, {
        name: `  ${named("Night")}   shift `,
        description: " Packs at night. ",
        permissions: ["orders.fulfil", "products.stock"],
      });
      const role = await db.staffRole.findUniqueOrThrow({ where: { id: roleId } });
      expect(role).toMatchObject({
        name: `${named("Night")} shift`,
        nameKey: roleNameKey(`${named("Night")} shift`),
        description: "Packs at night.",
        permissions: ["orders.fulfil", "orders.view", "products.stock", "products.view"],
        version: 1,
      });
      expect(cacheCalls.some((call) => call.fn === "refresh")).toBe(true);

      const [event] = await eventsAbout(roleId);
      expect(event).toMatchObject({
        action: "role.created",
        outcome: "done",
        actorId: owner.id,
        targetName: `${named("Night")} shift`,
        details: { permissions: ["orders.fulfil", "orders.view", "products.stock", "products.view"], fromRoleId: null },
      });
    });

    it("starts a duplicate as a copy and records the role it came from", async () => {
      const draft = await asOwner(() => getRoleDraft(SUPPORT_ROLE_ID));
      const support = await db.staffRole.findUniqueOrThrow({ where: { id: SUPPORT_ROLE_ID } });
      expect(draft).toMatchObject({
        description: support.description,
        permissions: closePermissions(support.permissions as string[]),
        from: { id: SUPPORT_ROLE_ID, name: support.name },
        leftOut: [],
        editor: { mustStayBelow: false },
      });
      expect(draft.name).toMatch(/^Copy of /);

      const roleId = await createThroughAction(owner, {
        name: named("Support copy"),
        permissions: draft.permissions,
        fromRoleId: SUPPORT_ROLE_ID,
      });
      const [event] = await eventsAbout(roleId);
      expect(event?.details).toMatchObject({ fromRoleId: SUPPORT_ROLE_ID });
    });

    it("leaves out of a copy the keys the actor lacks, and starts blank from an unknown role", async () => {
      const ownKeys = closePermissions(["roles.manage", "orders.fulfil", "reviews.moderate"]);
      const maker = await createStaff(ownKeys);
      const draft = await asAccount(maker, () => getRoleDraft("role-admin"));
      expect(draft.permissions).toEqual(ownKeys);
      expect(draft.leftOut).toContain("Refund orders");
      expect(draft.leftOut).not.toContain("Fulfil orders");
      expect(draft.editor).toEqual({ grantable: ownKeys, mustStayBelow: true });

      const blank = await asOwner(() => getRoleDraft("cnosuchrole000000000000000"));
      expect(blank).toMatchObject({ name: "", permissions: [], from: null });
    });

    it("goes back to the add-account form with the new role, and ignores any other returnTo", async () => {
      const backId = await createThroughAction(
        owner,
        { name: named("For an account"), permissions: ["orders.view"], returnTo: "new-account" },
        REDIRECT_TO_NEW_ACCOUNT,
      );
      expect(await db.staffRole.count({ where: { id: backId } })).toBe(1);

      for (const returnTo of ["https://evil.example/", "/admin/users", "new-account/../x"]) {
        const id = await createThroughAction(owner, { name: named(`Elsewhere ${returnTo.length}`), permissions: ["orders.view"], returnTo });
        expect(await db.staffRole.count({ where: { id } })).toBe(1);
      }
    });

    it("refuses a name another role holds, in any letter case or spacing, and the reserved ones", async () => {
      await makeRole("Taken", ["orders.view"]);
      const state = await asOwner(() =>
        createRoleAction(IDLE_FORM_STATE, roleForm({ name: `  ${named("TAKEN").toLowerCase()}  `, permissions: ["orders.view"] })),
      );
      expect(state).toMatchObject({ status: "error", fieldErrors: { name: [ROLE_NAME_TAKEN_MESSAGE] } });
      const preset = await asOwner(() => createRoleAction(IDLE_FORM_STATE, roleForm({ name: "  support ", permissions: ["orders.view"] })));
      expect(preset.fieldErrors?.name).toEqual([ROLE_NAME_TAKEN_MESSAGE]);

      for (const name of ["Owner", "customer", " NONE "]) {
        const reserved = await asOwner(() => createRoleAction(IDLE_FORM_STATE, roleForm({ name, permissions: ["orders.view"] })));
        expect(reserved.fieldErrors?.name).toEqual([RESERVED_ROLE_NAME_MESSAGE]);
      }
      expect(await db.staffRole.count({ where: { nameKey: { in: ["customer", "none"] } } })).toBe(0);
    });

    it("refuses unknown keys and a role without any", async () => {
      const unknown = await asOwner(() =>
        createRoleAction(IDLE_FORM_STATE, roleForm({ name: named("Unknown"), permissions: ["orders.view", "orders.teleport"] })),
      );
      expect(unknown.fieldErrors?.permissions).toEqual([UNKNOWN_PERMISSION_MESSAGE]);
      const empty = await asOwner(() => createRoleAction(IDLE_FORM_STATE, roleForm({ name: named("Empty"), permissions: [] })));
      expect(empty.status).toBe("error");
      expect(await db.staffRole.count({ where: { name: { in: [named("Unknown"), named("Empty")] } } })).toBe(0);
    });

    it("keeps a non-Owner's new role strictly below their own access, even for keys posted by hand", async () => {
      const maker = await createStaff(["roles.manage", "orders.fulfil"]);
      const own = closePermissions(["roles.manage", "orders.fulfil"]);

      const lacking = await asAccount(maker, () =>
        createRoleAction(IDLE_FORM_STATE, roleForm({ name: named("Lacking"), permissions: ["orders.refund"] })),
      );
      expect(lacking).toMatchObject({ status: "error", message: DENY_MESSAGES.role_above_you });
      const peer = await asAccount(maker, () => createRoleAction(IDLE_FORM_STATE, roleForm({ name: named("Peer"), permissions: own })));
      expect(peer).toMatchObject({ status: "error", message: DENY_MESSAGES.role_above_you });
      expect(await db.staffRole.count({ where: { name: { in: [named("Lacking"), named("Peer")] } } })).toBe(0);

      const refusals = await refusalsBy(maker.id);
      expect(refusals.map((event) => event.details)).toHaveLength(2);
      expect(refusals.map((event) => event.details)).toEqual(
        expect.arrayContaining([
          { attempted: "role.created", reason: "role_above_you", roleName: named("Lacking") },
          { attempted: "role.created", reason: "role_above_you", roleName: named("Peer") },
        ]),
      );
      expect(refusals.every((event) => event.outcome === "refused" && event.targetType === "role")).toBe(true);

      const belowId = await createThroughAction(maker, { name: named("Below"), permissions: ["orders.fulfil"] });
      expect((await readRole(belowId))?.permissions).toEqual(["orders.fulfil", "orders.view"]);
    });
  });

  describe("saving", () => {
    let roleId = "";
    let member: StaffFixture;

    beforeAll(async () => {
      roleId = await makeRole("Editable", ["orders.fulfil", "orders.note", "reviews.moderate"], "Before.");
      member = await createStaff(roleId);
    });

    const save = (fields: Partial<RoleFields>, actor: StaffFixture = owner, id = roleId) =>
      asAccount(actor, async () => {
        const stored = await readRole(id);
        return updateRoleAction(
          id,
          IDLE_FORM_STATE,
          roleForm({
            name: stored?.name ?? "",
            description: stored?.description ?? "",
            permissions: (stored?.permissions as string[]) ?? [],
            version: stored?.version ?? 0,
            ...fields,
          }),
        );
      });

    it("removes keys without a password, keeps the members' sessions, and their next request reads the new set", async () => {
      await asAccount(member, () => getCurrentStaff());
      const sessionsBefore = await db.session.count({ where: { userId: member.id } });
      expect(sessionsBefore).toBeGreaterThan(0);

      const state = await save({ permissions: ["orders.fulfil", "orders.note"], description: "After." });
      expect(state).toMatchObject({ status: "success" });
      expect(await readRole(roleId)).toMatchObject({
        description: "After.",
        permissions: ["orders.fulfil", "orders.note", "orders.view"],
        version: 2,
      });
      expect(cacheCalls).toEqual(
        expect.arrayContaining([
          { fn: "updateTag", args: [staffRoleTag(roleId)] },
          { fn: "refresh", args: [] },
        ]),
      );
      expect(await db.session.count({ where: { userId: member.id } })).toBe(sessionsBefore);
      const seen = await asAccount(member, () => getCurrentStaff());
      expect(seen?.access.permissions).toEqual(["orders.fulfil", "orders.note", "orders.view"]);

      const updated = (await eventsAbout(roleId)).find((event) => event.action === "role.updated");
      expect(updated?.details).toEqual({
        descriptionChanged: true,
        added: [],
        removed: ["reviews.moderate", "reviews.view"],
        version: 2,
        members: 1,
      });
    });

    it("asks for the actor's password before adding keys, records a wrong one, and saves with the right one", async () => {
      const missing = await save({ permissions: ["orders.fulfil", "orders.note", "orders.cancel"] });
      expect(missing.fieldErrors?.currentPassword).toEqual([STEP_UP_REQUIRED_MESSAGE]);
      const wrong = await save({ permissions: ["orders.fulfil", "orders.note", "orders.cancel"], currentPassword: "not-it-at-all" });
      expect(wrong.fieldErrors?.currentPassword).toEqual([WRONG_STEP_UP_PASSWORD_MESSAGE]);
      expect((await readRole(roleId))?.version).toBe(2);
      const refused = (await eventsAbout(roleId)).filter((event) => event.action === "access.refused");
      expect(refused.at(-1)?.details).toEqual({ attempted: "role.updated", reason: "wrong_password" });

      const saved = await save({
        name: named("Editable renamed"),
        permissions: ["orders.fulfil", "orders.note", "orders.cancel"],
        currentPassword: OWNER_PASSWORD,
      });
      expect(saved).toMatchObject({ status: "success" });
      const updated = (await eventsAbout(roleId)).filter((event) => event.action === "role.updated").at(-1);
      expect(updated).toMatchObject({ targetName: named("Editable renamed") });
      expect(updated?.details).toEqual({
        name: { from: named("Editable"), to: named("Editable renamed") },
        descriptionChanged: false,
        added: ["orders.cancel"],
        removed: [],
        version: 3,
        members: 1,
      });
    });

    it("refuses a save opened on an older version, and changes nothing", async () => {
      const before = await readRole(roleId);
      const state = await save({ permissions: ["orders.fulfil"], version: (before?.version ?? 1) - 1 });
      expect(state).toMatchObject({ status: "error", message: STALE_ROLE_MESSAGE });
      expect(await readRole(roleId)).toEqual(before);
    });

    it("writes and records nothing for a form that changes nothing", async () => {
      const before = await readRole(roleId);
      const eventCount = (await eventsAbout(roleId)).length;
      const state = await save({});
      expect(state).toEqual({ status: "success", message: ROLE_UNCHANGED_MESSAGE });
      expect(await readRole(roleId)).toEqual(before);
      expect(await eventsAbout(roleId)).toHaveLength(eventCount);
    });

    it("keeps the Owner role fixed for everyone", async () => {
      const before = await readRole(OWNER_ROLE_ID);
      const state = await asOwner(() =>
        updateRoleAction(OWNER_ROLE_ID, IDLE_FORM_STATE, roleForm({ name: "Owners", permissions: ["orders.view"], version: before?.version })),
      );
      expect(state).toMatchObject({ status: "error", message: DENY_MESSAGES.owner_role_fixed });
      expect(await readRole(OWNER_ROLE_ID)).toEqual(before);
    });

    it("lets nobody change the role they hold", async () => {
      const holderRoleId = await makeRole("Holder", ["roles.manage", "orders.fulfil", "reviews.moderate"]);
      const holder = await withPassword(await createStaff(holderRoleId));
      const before = await readRole(holderRoleId);
      const state = await save({ permissions: ["roles.manage", "orders.fulfil"] }, holder, holderRoleId);
      expect(state).toMatchObject({ status: "error", message: DENY_MESSAGES.own_role });
      expect(await readRole(holderRoleId)).toEqual(before);
    });

    it("keeps a non-Owner's edits strictly below their own access, before and after", async () => {
      const editor = await withPassword(await createStaff(["roles.manage", "orders.fulfil", "reviews.moderate"]));
      const below = await makeRole("Below editor", ["orders.fulfil"]);
      const above = await makeRole("Above editor", ["orders.refund"]);

      // A role the actor does not reach is refused whatever the change.
      const aboveBefore = await readRole(above);
      expect(await save({ permissions: ["orders.view"] }, editor, above)).toMatchObject({ message: DENY_MESSAGES.role_above_you });
      expect(await readRole(above)).toEqual(aboveBefore);

      // Lifting a role below the actor to a key they lack, or to their own level, is refused too.
      const belowBefore = await readRole(below);
      const lacking = await save({ permissions: ["orders.fulfil", "orders.refund"], currentPassword: OWNER_PASSWORD }, editor, below);
      expect(lacking).toMatchObject({ message: DENY_MESSAGES.role_above_you });
      const peer = await save(
        { permissions: ["roles.manage", "orders.fulfil", "reviews.moderate"], currentPassword: OWNER_PASSWORD },
        editor,
        below,
      );
      expect(peer).toMatchObject({ message: DENY_MESSAGES.role_above_you });
      expect(await readRole(below)).toEqual(belowBefore);

      const allowed = await save({ permissions: ["orders.fulfil", "reviews.moderate"], currentPassword: OWNER_PASSWORD }, editor, below);
      expect(allowed).toMatchObject({ status: "success" });
    });
  });

  describe("deleting", () => {
    const remove = (roleId: string, version: number, actor: StaffFixture = owner) =>
      asAccount(actor, () => deleteRoleAction(roleId, version));

    it("refuses a role that has members, and the foreign key backs the rule up", async () => {
      const roleId = await makeRole("In use", ["orders.view"]);
      await createStaff(roleId);
      const result = await remove(roleId, 1);
      expect(result).toMatchObject({ ok: false, error: { code: "CONFLICT", message: DENY_MESSAGES.role_in_use } });
      expect(await db.staffRole.count({ where: { id: roleId } })).toBe(1);
      await expect(db.staffRole.delete({ where: { id: roleId } })).rejects.toThrow();
      expect(await db.staffRole.count({ where: { id: roleId } })).toBe(1);
    });

    it("deletes a role without members, records its keys and expires its tag", async () => {
      const roleId = await makeRole("Unused", ["reviews.moderate"]);
      const stale = await remove(roleId, 7);
      expect(stale).toMatchObject({ ok: false, error: { code: "CONFLICT", message: STALE_ROLE_MESSAGE } });
      resetCacheCalls();

      const result = await remove(roleId, 1);
      expect(result).toMatchObject({ ok: true, data: { roleId, name: named("Unused") } });
      expect(await db.staffRole.count({ where: { id: roleId } })).toBe(0);
      expect(cacheCalls).toContainEqual({ fn: "updateTag", args: [staffRoleTag(roleId)] });
      const deleted = (await eventsAbout(roleId)).find((event) => event.action === "role.deleted");
      expect(deleted?.details).toEqual({ permissions: ["reviews.moderate", "reviews.view"] });
    });

    it("never deletes the Owner role or the actor's own", async () => {
      const ownerRole = await readRole(OWNER_ROLE_ID);
      expect(await remove(OWNER_ROLE_ID, ownerRole?.version ?? 1)).toMatchObject({
        ok: false,
        error: { message: DENY_MESSAGES.owner_role_fixed },
      });
      const holderRoleId = await makeRole("Own delete", ["roles.manage", "orders.view"]);
      const holder = await createStaff(holderRoleId);
      expect(await remove(holderRoleId, 1, holder)).toMatchObject({ ok: false, error: { message: DENY_MESSAGES.own_role } });
      expect(await db.staffRole.count({ where: { id: { in: [OWNER_ROLE_ID, holderRoleId] } } })).toBe(2);
    });
  });

  describe("the sheet", () => {
    let roleId = "";

    beforeAll(async () => {
      roleId = await makeRole("Sheet", ["orders.fulfil"]);
    });

    it("gives a role that may change it the editor, with the keys it may grant", async () => {
      const tree = await asOwner(() => RoleSheet({ params: Promise.resolve({ roleId }) }));
      const [editor] = findElements(tree, RoleEditor);
      expect(editor?.props).toMatchObject({
        isNew: false,
        version: 1,
        grantable: [...ALL_PERMISSIONS],
        mustStayBelow: false,
        stored: { name: named("Sheet"), permissions: ["orders.fulfil", "orders.view"] },
      });
      expect(findElements(tree, RolePermissionsView)).toHaveLength(0);
      const sheet = await asOwner(() => getStaffRole(roleId));
      expect(sheet).toMatchObject({ canDuplicate: true, delete: { enabled: true }, role: { readOnlyReason: null } });
    });

    it("shows the permissions read-only, with the reason, to a role that may only look", async () => {
      const looker = await createStaff(["roles.view"]);
      const tree = await asAccount(looker, () => RoleSheet({ params: Promise.resolve({ roleId }) }));
      expect(findElements(tree, RoleEditor)).toHaveLength(0);
      expect(findElements(tree, RolePermissionsView)).toHaveLength(1);
      expect(textsOf(tree).some((text) => /^View only\. Your role, .+, can't create or change roles\.$/.test(text))).toBe(true);
      const sheet = await asAccount(looker, () => getStaffRole(roleId));
      expect(sheet).toMatchObject({ editor: null, canDuplicate: false, delete: "hidden", role: { members: null } });
    });

    it("shows the Owner role fixed, and an actor's own role read-only", async () => {
      const ownerSheet = await asOwner(() => getStaffRole(OWNER_ROLE_ID));
      expect(ownerSheet).toMatchObject({ editor: null, delete: "hidden", role: { readOnlyReason: OWNER_ROLE_FIXED_NOTE } });
      const tree = await asOwner(() => RoleSheet({ params: Promise.resolve({ roleId: OWNER_ROLE_ID }) }));
      expect(textsOf(tree)).toContain(OWNER_ROLE_FIXED_NOTE);

      const holderRoleId = await makeRole("Own sheet", ["roles.manage", "users.view"]);
      const holder = await createStaff(holderRoleId);
      const own = await asAccount(holder, () => getStaffRole(holderRoleId));
      expect(own).toMatchObject({
        editor: null,
        delete: { enabled: false, reason: DENY_MESSAGES.own_role },
        role: { readOnlyReason: `View only. ${DENY_MESSAGES.own_role}`, members: [{ id: holder.id }] },
      });
    });

    it("lists member names only with users.view, and blocks Delete while the role has members", async () => {
      const withMembers = await makeRole("With members", ["orders.view"]);
      const member = await createStaff(withMembers);
      const sheet = await asOwner(() => getStaffRole(withMembers));
      expect(sheet?.role.members?.map((entry) => entry.id)).toEqual([member.id]);
      expect(sheet?.delete).toEqual({ enabled: false, reason: DENY_MESSAGES.role_in_use });
      expect(sheet?.role.deleteBlockedReason).toBe(DENY_MESSAGES.role_in_use);
      const deleteButton = findElementsWhere(
        await asOwner(() => RoleSheet({ params: Promise.resolve({ roleId: withMembers }) })),
        (props) => "deleteState" in props,
      );
      expect(deleteButton[0]?.props.deleteState).toEqual({ enabled: false, reason: DENY_MESSAGES.role_in_use });
    });

    it("starts the new-role form from the role it copies, and keeps only the add-account returnTo", async () => {
      const tree = await asOwner(() =>
        NewRoleForm({ searchParams: Promise.resolve({ from: SUPPORT_ROLE_ID, returnTo: "new-account" }) }),
      );
      const [editor] = findElements(tree, RoleEditor);
      expect(editor?.props).toMatchObject({ isNew: true, version: 0, fromRoleId: SUPPORT_ROLE_ID, returnTo: "new-account" });
      expect((editor?.props.stored as { name: string }).name).toMatch(/^Copy of /);

      const elsewhere = await asOwner(() => NewRoleForm({ searchParams: Promise.resolve({ returnTo: "https://evil.example" }) }));
      expect(findElements(elsewhere, RoleEditor)[0]?.props).toMatchObject({ returnTo: null, fromRoleId: null });
    });
  });

  describe("who may see and change roles", () => {
    const targets = { update: "", updateService: "", remove: "", removeService: "", sheet: "" };
    const roleState = (id: string) => readRole(id);
    const nameCount = (label: string) => db.staffRole.count({ where: { nameKey: roleNameKey(named(label)) } });

    beforeAll(async () => {
      for (const key of Object.keys(targets) as (keyof typeof targets)[]) {
        // roles.view alone: strictly below the least that may manage roles (roles.view + roles.manage).
        targets[key] = await makeRole(`Guard ${key}`, ["roles.view"]);
      }
    });

    /** The target as stored: a save that changes nothing, so the allowed try leaves it as it was. */
    const unchangedUpdate = (label: string) => roleForm({ name: named(`Guard ${label}`), permissions: ["roles.view"], version: 1 });

    describeGuardRows(
      [
        {
          name: "createRoleAction",
          kind: "action",
          needs: "roles.manage",
          run: () => createRoleAction(IDLE_FORM_STATE, roleForm({ name: named("Guard new"), permissions: ["roles.view"] })),
          // A valid form would end in the redirect to the new role: an invalid one answers.
          allowedRun: () => createRoleAction(IDLE_FORM_STATE, roleForm({ name: "", permissions: ["roles.view"] })),
          state: () => nameCount("Guard new"),
        },
        {
          name: "updateRoleAction",
          kind: "action",
          needs: "roles.manage",
          run: () => updateRoleAction(targets.update, IDLE_FORM_STATE, unchangedUpdate("update")),
          state: () => roleState(targets.update),
        },
        {
          name: "deleteRoleAction",
          kind: "action",
          needs: "roles.manage",
          run: () => deleteRoleAction(targets.remove, 1),
          state: () => roleState(targets.remove),
        },
        {
          name: "createStaffRole",
          kind: "service",
          needs: "roles.manage",
          run: () => createStaffRole(roleInput({ name: named("Guard service"), permissions: ["roles.view"] })),
          state: () => nameCount("Guard service"),
        },
        {
          name: "updateStaffRole",
          kind: "service",
          needs: "roles.manage",
          run: () =>
            updateStaffRole(
              targets.updateService,
              roleInput({ name: named("Guard updateService"), description: "Changed.", permissions: ["roles.view"], version: 1 }),
            ),
          state: () => roleState(targets.updateService),
        },
        {
          name: "deleteStaffRole",
          kind: "service",
          needs: "roles.manage",
          run: () => deleteStaffRole({ roleId: targets.removeService, version: 1 }),
          state: () => roleState(targets.removeService),
        },
        { name: "listStaffRoles", kind: "read", needs: "roles.view", run: () => listStaffRoles() },
        { name: "getRoleComparison", kind: "read", needs: "roles.view", run: () => getRoleComparison() },
        { name: "getStaffRole", kind: "read", needs: "roles.view", run: () => getStaffRole(targets.sheet) },
        { name: "getRoleDraft", kind: "read", needs: "roles.manage", run: () => getRoleDraft(SUPPORT_ROLE_ID) },
        { name: "RoleList", kind: "read", needs: "roles.view", run: () => RoleList() },
        { name: "RoleComparisonGrid", kind: "read", needs: "roles.view", run: () => RoleComparisonGrid() },
        {
          name: "RoleSheet",
          kind: "read",
          needs: "roles.view",
          run: () => RoleSheet({ params: Promise.resolve({ roleId: targets.sheet }) }),
        },
        {
          name: "NewRoleForm",
          kind: "read",
          needs: "roles.manage",
          run: () => NewRoleForm({ searchParams: Promise.resolve({ from: SUPPORT_ROLE_ID }) }),
        },
      ],
      () => ({ id: customerId }),
    );

    it("answers a stale or malformed id with an error and writes nothing", async () => {
      const state: FormState = await asOwner(() =>
        updateRoleAction("../../etc/passwd", IDLE_FORM_STATE, roleForm({ name: named("X"), permissions: ["orders.view"] })),
      );
      expect(state.status).toBe("error");
      expect(await asOwner(() => deleteRoleAction("../../etc/passwd", 1))).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
      expect(await asOwner(() => getStaffRole("cnosuchrole000000000000000"))).toBeNull();
    });
  });
});
