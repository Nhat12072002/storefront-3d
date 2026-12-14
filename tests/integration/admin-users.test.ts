import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  io: async () => undefined,
}));
vi.mock("next/headers", () => import("./support/request-context"));

import { randomBytes } from "node:crypto";

import {
  changeUserRoleAction,
  createUserAction,
  deleteUserAction,
  disableUserAction,
  enableUserAction,
  resetUserPasswordAction,
  searchRoleCandidatesAction,
  signOutUserEverywhereAction,
} from "@/actions/admin/users";
import { AuditEventDetails } from "@/components/admin/audit/audit-event-details";
import { DataTable } from "@/components/admin/kit";
import { NewAccount } from "@/components/admin/users/new-account";
import { NewAccountForm } from "@/components/admin/users/new-account-form";
import { AddMemberButton } from "@/components/admin/users/role-member-controls";
import { RoleMembers } from "@/components/admin/users/role-members";
import { UserActions } from "@/components/admin/users/user-actions";
import { UserList } from "@/components/admin/users/user-list";
import { RecentChangesPanel } from "@/components/admin/users/user-panels";
import { UserSheet } from "@/components/admin/users/user-sheet";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { DENY_MESSAGES, OWNER_ROLE_ID, legacyRoleFor, type Permission } from "@/domain/access";
import { OrderStatus, ReviewStatus } from "@/generated/prisma/enums";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { sessionUserTag } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { AUDIT_LIST } from "@/lib/validation/admin/audit";
import { CONFIRM_EMAIL_MESSAGE, USER_LIST, userCreateSchema } from "@/lib/validation/admin/users";
import { STEP_UP_REQUIRED_MESSAGE } from "@/server/admin/access/reauth";
import {
  getAdminUser,
  getRoleMembers,
  getUserFigures,
  getUserFormOptions,
  isStaffAccount,
  listAdminUsers,
  listUserRoleFilterOptions,
} from "@/server/admin/access/users-read";
import {
  changeUserRole,
  createUser,
  deleteUser,
  resetUserPassword,
  setUserDisabled,
  signOutUserEverywhere,
} from "@/server/admin/access/users-write";
import { IDLE_FORM_STATE } from "@/types/action";

import { hasSeededDatabase } from "../setup/test-db";
import { cacheCalls, resetCacheCalls } from "../stubs/next-cache";
import { describeGuardRows, findElements, findElementsWhere, textsOf } from "./support/guard-rows";
import { asAccount, createStaff, destroyStaff, expectNotFoundDigest, startSession, type StaffFixture } from "./support/staff";

/**
 * The admin's users area (spec 5, 6): the list and its figures, an account's sheet, creating accounts,
 * and every account action (role, disable and enable, password reset, sign-out, delete), each with its
 * rules, its password question, its clean-up and its audit row. Then a role sheet's Members panel,
 * which adds and removes members through the same role change. Then who may do what.
 *
 * Each describe acts as its own staff account, so no actor runs out of its budgets (30 access writes,
 * 10 password checks) on someone else's test. Every account the tests act on is made for this run
 * (its email domain and last name carry the run id); audit rows outlive them, so assertions read only
 * rows about this run's accounts.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const SUPPORT_ROLE_ID = "role-support";
const ADMIN_ROLE_ID = "role-admin";
/** Well-formed, but no row has it. */
const UNKNOWN_ID = "cusersunknownaccount000000";
const MALFORMED_ID = "../../etc/passwd";
const ADDRESS = {
  firstName: "Test",
  lastName: "Customer",
  line1: "Vesterbrogade 10",
  city: "Copenhagen",
  postalCode: "1620",
  country: "DK",
};

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * DAY_MS);
}

function formOf(fields: Record<string, string>): FormData {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  return form;
}

/** Everything console printed while `work` ran: a password must never be in it. */
async function captureConsole<T>(work: () => Promise<T>): Promise<{ result: T; printed: string }> {
  const lines: string[] = [];
  const spies = (["log", "info", "warn", "error", "debug"] as const).map((method) =>
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      lines.push(args.map((arg) => (arg instanceof Error ? `${arg.message} ${arg.stack}` : JSON.stringify(arg))).join(" "));
    }),
  );
  try {
    return { result: await work(), printed: lines.join("\n") };
  } finally {
    for (const spy of spies) spy.mockRestore();
  }
}

describe.skipIf(!hasSeededDatabase)("admin users", () => {
  const run = randomBytes(3).toString("hex");
  const domain = `itest-users-${run}.example`;
  /** Every staff account acting here has this password, for the step-up questions. */
  const PASSWORD = `users-test-${run}-password`;
  let passwordHash = "";
  let productId = "";

  interface AccountOptions {
    firstName?: string;
    roleId?: string;
    disabled?: boolean;
    passwordDue?: boolean;
    createdAt?: Date;
    lastLoginAt?: Date | null;
    assignedById?: string;
  }

  /** An account of this run: `<label>@<domain>`, last name `<label>-<run>`. */
  async function createAccount(label: string, options: AccountOptions = {}) {
    const isDisabled = options.disabled ?? false;
    return db.user.create({
      data: {
        email: `${label}@${domain}`,
        passwordHash: "not-a-real-hash",
        firstName: options.firstName ?? "Test",
        lastName: `${label}-${run}`,
        role: legacyRoleFor({ isOwner: options.roleId === OWNER_ROLE_ID, isDisabled }),
        disabledAt: isDisabled ? new Date() : null,
        passwordChangeRequired: options.passwordDue ?? false,
        createdAt: options.createdAt,
        lastLoginAt: options.lastLoginAt ?? null,
        staffMembership: options.roleId
          ? { create: { roleId: options.roleId, assignedById: options.assignedById ?? null } }
          : undefined,
      },
      select: { id: true, email: true, firstName: true, lastName: true },
    });
  }

  /** Staff who act in a test, with PASSWORD as their own. */
  async function createActor(role: string | readonly Permission[]): Promise<StaffFixture> {
    const actor = await createStaff(role);
    await db.user.update({ where: { id: actor.id }, data: { passwordHash } });
    return actor;
  }

  const nameOf = (account: { firstName: string; lastName: string }) => `${account.firstName} ${account.lastName}`;
  const sessionsOf = (userId: string) => db.session.count({ where: { userId } });
  const eventsAbout = (targetId: string) =>
    db.accessEvent.findMany({
      where: { targetId },
      orderBy: { createdAt: "asc" },
      select: { action: true, outcome: true, actorId: true, actorRole: true, targetEmail: true, details: true },
    });
  const expiredTag = (userId: string) => cacheCalls.some((call) => call.fn === "updateTag" && call.args[0] === sessionUserTag(userId));

  async function signedIn(userId: string, devices: number): Promise<void> {
    for (let device = 0; device < devices; device += 1) await startSession(userId);
  }

  async function addResetLinkAndDraft(userId: string, label: string): Promise<void> {
    await db.passwordResetToken.create({
      data: { tokenHash: `users-${run}-${label}`, userId, expiresAt: new Date(Date.now() + DAY_MS) },
    });
    await db.appearanceDraft.create({ data: { userId, value: {} } });
  }

  async function createOrder(userId: string, label: string): Promise<void> {
    await db.order.create({
      data: {
        number: `IU-${run}-${label}`.toUpperCase(),
        userId,
        email: `order-${label}@${domain}`,
        status: OrderStatus.PAID,
        subtotal: 10_000,
        shippingTotal: 0,
        taxTotal: 0,
        grandTotal: 10_000,
        shippingMethodName: "Ground",
        shippingAddress: ADDRESS,
        billingAddress: ADDRESS,
        placedAt: daysAgo(2),
      },
    });
  }

  const roleForm = (userId: string, roleId: string | null, expectedRoleId: string | null, password = "") =>
    formOf({ userId, roleId: roleId ?? "", expectedRoleId: expectedRoleId ?? "", currentPassword: password });
  const changeRoleAs = (actor: StaffFixture, form: FormData) => asAccount(actor, () => changeUserRoleAction(IDLE_FORM_STATE, form));

  const newAccountForm = (label: string, fields: Record<string, string> = {}) =>
    formOf({
      firstName: "New",
      lastName: `${label}-${run}`,
      email: `${label}@${domain}`,
      roleId: "",
      passwordMode: "generate",
      password: "",
      passwordConfirm: "",
      currentPassword: "",
      ...fields,
    });

  beforeAll(async () => {
    passwordHash = await hashPassword(PASSWORD);
    productId = (await db.product.findFirstOrThrow({ select: { id: true } })).id;
  });

  afterAll(async () => {
    await db.review.deleteMany({ where: { title: { endsWith: run } } });
    await db.order.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
    const accounts = await db.user.findMany({ where: { email: { endsWith: `@${domain}` } }, select: { id: true } });
    await db.appearanceDraft.deleteMany({ where: { userId: { in: accounts.map((account) => account.id) } } });
    // Sessions, reset links and staff memberships go with their users.
    await db.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
    await destroyStaff();
  });

  beforeEach(() => {
    resetCacheCalls();
  });

  describe("the list", () => {
    let owner: StaffFixture;
    const ids = { ana: "", bo: "", cy: "", dee: "" };
    const list = (params: Record<string, string> = {}) =>
      asAccount(owner, () => listAdminUsers(USER_LIST.parse({ q: `list ${run}`, ...params })));
    const firstNames = async (params: Record<string, string> = {}) => (await list(params)).items.map((row) => row.firstName);

    beforeAll(async () => {
      owner = await createActor(OWNER_ROLE_ID);
      ids.ana = (await createAccount("list-ana", { firstName: "Ana", createdAt: daysAgo(40), lastLoginAt: daysAgo(3) })).id;
      ids.bo = (await createAccount("list-bo", { firstName: "Bo", createdAt: daysAgo(20), disabled: true })).id;
      ids.cy = (await createAccount("list-cy", { firstName: "Cy", createdAt: daysAgo(10), lastLoginAt: daysAgo(20), passwordDue: true })).id;
      ids.dee = (
        await createAccount("list-dee", { firstName: "Dee", createdAt: daysAgo(5), lastLoginAt: daysAgo(1), roleId: SUPPORT_ROLE_ID })
      ).id;
    });

    it("lists customers and staff alike, newest first, with role, status and last sign-in", async () => {
      const result = await list();
      expect(result.total).toBe(4);
      expect(result.items.map((row) => row.firstName)).toEqual(["Dee", "Cy", "Bo", "Ana"]);
      const byName = new Map(result.items.map((row) => [row.firstName, row]));
      expect(byName.get("Dee")).toMatchObject({
        id: ids.dee,
        email: `list-dee@${domain}`,
        role: { id: SUPPORT_ROLE_ID, name: "Support", isOwner: false },
        status: "active",
      });
      expect(byName.get("Bo")).toMatchObject({ role: null, status: "disabled", lastSignInAt: null });
      expect(byName.get("Cy")?.status).toBe("password_due");
      // Nothing about how to sign in as them.
      expect(Object.keys(byName.get("Ana") ?? {})).not.toContain("passwordHash");
    });

    it("filters by role, status and last sign-in", async () => {
      expect(await firstNames({ role: "customers" })).toEqual(["Cy", "Bo", "Ana"]);
      expect(await firstNames({ role: "staff" })).toEqual(["Dee"]);
      expect(await firstNames({ role: SUPPORT_ROLE_ID })).toEqual(["Dee"]);
      expect(await firstNames({ role: OWNER_ROLE_ID })).toEqual([]);
      expect(await firstNames({ status: "active" })).toEqual(["Dee", "Ana"]);
      expect(await firstNames({ status: "disabled" })).toEqual(["Bo"]);
      expect(await firstNames({ status: "password_due" })).toEqual(["Cy"]);
      expect(await firstNames({ signedIn: "7d" })).toEqual(["Dee", "Ana"]);
      expect(await firstNames({ signedIn: "30d" })).toEqual(["Dee", "Cy", "Ana"]);
      expect(await firstNames({ signedIn: "never" })).toEqual(["Bo"]);
      expect(await firstNames({ role: "customers", signedIn: "30d" })).toEqual(["Cy", "Ana"]);
    });

    it("sorts by last sign-in, never-signed-in accounts last either way, and by name", async () => {
      expect(await firstNames({ sort: "lastSignIn" })).toEqual(["Dee", "Ana", "Cy", "Bo"]);
      expect(await firstNames({ sort: "lastSignIn", dir: "asc" })).toEqual(["Cy", "Ana", "Dee", "Bo"]);
      expect(await firstNames({ sort: "name" })).toEqual(["Ana", "Bo", "Cy", "Dee"]);
      expect(await firstNames({ sort: "joined", dir: "asc" })).toEqual(["Ana", "Bo", "Cy", "Dee"]);
    });

    it("searches each word in names and emails, case aside", async () => {
      expect(await firstNames({ q: `ANA ${run.toUpperCase()}` })).toEqual(["Ana"]);
      expect(await firstNames({ q: `list-dee@${domain}` })).toEqual(["Dee"]);
      expect(await firstNames({ q: `dee ana ${run}` })).toEqual([]);
    });

    it("offers every role to filter by, Owner first", async () => {
      const roles = await asAccount(owner, () => listUserRoleFilterOptions());
      expect(roles[0]).toEqual({ id: OWNER_ROLE_ID, name: "Owner" });
      expect(roles.map((role) => role.id)).toEqual(expect.arrayContaining([SUPPORT_ROLE_ID, ADMIN_ROLE_ID]));
    });

    it("counts accounts, staff, recent sign-ins and sign-ups, and disabled accounts", async () => {
      const before = await asAccount(owner, () => getUserFigures());
      await createAccount("figures-staff", { roleId: SUPPORT_ROLE_ID, lastLoginAt: daysAgo(1) });
      await createAccount("figures-off", { disabled: true, createdAt: daysAgo(40) });
      await createAccount("figures-new", { lastLoginAt: daysAgo(31) });
      const after = await asAccount(owner, () => getUserFigures());
      expect(after).toEqual({
        accounts: before.accounts + 3,
        staff: before.staff + 1,
        signedInRecently: before.signedInRecently + 1,
        joinedRecently: before.joinedRecently + 2,
        disabled: before.disabled + 1,
        recentDays: 30,
      });
    });

    it("renders the list's rows, linked to each sheet", async () => {
      const tree = await asAccount(owner, () => UserList({ searchParams: Promise.resolve({ q: `list ${run}` }) }));
      const [table] = findElements(tree, DataTable);
      const rows = table?.props.rows as Array<{ id: string }>;
      expect(rows.map((row) => row.id)).toEqual([ids.dee, ids.cy, ids.bo, ids.ana]);
      const rowHref = table?.props.rowHref as (row: { id: string }) => string;
      expect(rowHref({ id: ids.ana })).toBe(routes.adminUser(ids.ana));
    });
  });

  describe("the sheet", () => {
    let owner: StaffFixture;
    let admin: StaffFixture;
    let viewer: StaffFixture;
    let staffer: { id: string; email: string; firstName: string; lastName: string };
    let customer: { id: string; email: string; firstName: string; lastName: string };
    let ownerAccount: { id: string };
    const sheet = (userId: string, created = false) =>
      UserSheet({ params: Promise.resolve({ userId }), searchParams: Promise.resolve(created ? { created: "1" } : {}) });

    beforeAll(async () => {
      owner = await createActor(OWNER_ROLE_ID);
      admin = await createActor(ADMIN_ROLE_ID);
      viewer = await createActor(["users.view"]);
      staffer = await createAccount("sheet-staff", { roleId: SUPPORT_ROLE_ID, assignedById: owner.id });
      customer = await createAccount("sheet-customer");
      ownerAccount = await createAccount("sheet-owner", { roleId: OWNER_ROLE_ID });
      await signedIn(staffer.id, 1);
      await db.session.create({
        data: { tokenHash: `users-${run}-expired`, userId: staffer.id, expiresAt: daysAgo(1), lastSeenAt: daysAgo(2) },
      });
      await createOrder(staffer.id, "sheet-staff");
    });

    it("reads the account, its access, its sessions and the actions an Owner may take", async () => {
      const user = await asAccount(owner, () => getAdminUser(staffer.id));
      expect(user).toMatchObject({
        id: staffer.id,
        email: staffer.email,
        role: { id: SUPPORT_ROLE_ID, name: "Support", isOwner: false },
        status: "active",
        access: { assignedBy: { id: owner.id, name: nameOf(owner) } },
        // The expired session is no device signed in.
        sessions: { active: 1 },
        orderCount: 1,
        canOpenCustomer: false,
        canOpenRole: true,
        canOpenAudit: true,
      });
      expect(user?.access?.description).toBeTruthy();
      expect(user?.actions).toEqual({
        change_role: { enabled: true, stepUp: false },
        disable: { enabled: true, stepUp: false },
        enable: "hidden",
        reset_password: { enabled: true, stepUp: true },
        sign_out: { enabled: true, stepUp: false },
        delete: { enabled: false, reason: DENY_MESSAGES.remove_role_first },
      });
      expect(user?.roleChoices?.[0]).toMatchObject({ id: null, name: "No staff role", isCurrent: false, blockedReason: null });
      expect(user?.roleChoices?.find((choice) => choice.id === SUPPORT_ROLE_ID)).toMatchObject({ isCurrent: true, stepUp: false });
      expect(user?.roleChoices?.find((choice) => choice.id === OWNER_ROLE_ID)).toMatchObject({ blockedReason: null, stepUp: true });
      expect(Array.isArray(user?.recentEvents)).toBe(true);
      expect(JSON.stringify(user)).not.toMatch(/passwordHash|tokenHash|not-a-real-hash/);
    });

    it("offers a customer's sheet with its customer link, and delete behind the password", async () => {
      const user = await asAccount(owner, () => getAdminUser(customer.id));
      expect(user).toMatchObject({ role: null, access: null, canOpenCustomer: true });
      expect(user?.actions.delete).toEqual({ enabled: true, stepUp: true });
      expect(user?.roleChoices?.[0]).toMatchObject({ id: null, isCurrent: true });
    });

    it("shows a role below the Owner why it may not act on an Owner or above its access", async () => {
      const onOwner = await asAccount(admin, () => getAdminUser(ownerAccount.id));
      expect(onOwner?.actions.disable).toEqual({ enabled: false, reason: DENY_MESSAGES.owner_only });
      expect(onOwner?.actions.change_role).toEqual({ enabled: false, reason: DENY_MESSAGES.owner_only });
      expect(onOwner?.roleChoices).toBeNull();

      const onCustomer = await asAccount(admin, () => getAdminUser(customer.id));
      const blocked = (id: string) => onCustomer?.roleChoices?.find((choice) => choice.id === id)?.blockedReason;
      expect(blocked(OWNER_ROLE_ID)).toBe("Above your access");
      expect(blocked(ADMIN_ROLE_ID)).toBe("Above your access");
      expect(blocked(SUPPORT_ROLE_ID)).toBeNull();

      const self = await asAccount(admin, () => getAdminUser(admin.id));
      expect(self?.actions.sign_out).toEqual({ enabled: false, reason: DENY_MESSAGES.self });
    });

    it("hides every action and the access log from a role that may only look", async () => {
      const user = await asAccount(viewer, () => getAdminUser(staffer.id));
      expect(Object.values(user?.actions ?? {})).toEqual(Array(6).fill("hidden"));
      expect(user).toMatchObject({ roleChoices: null, recentEvents: null, canOpenRole: false, canOpenAudit: false });
      const tree = await asAccount(viewer, () => sheet(staffer.id));
      expect(findElements(tree, UserActions)).toEqual([]);
    });

    it("renders the actions the server decided, and the created notice after a typed-password create", async () => {
      const tree = await asAccount(owner, () => sheet(customer.id, true));
      const [actions] = findElements(tree, UserActions);
      expect(actions?.props).toMatchObject({ userId: customer.id, email: customer.email, currentRoleId: null });
      const isCreatedNotice = (element: { type: unknown }) => (element.type as { name?: string }).name === "CreatedNotice";
      expect(findElementsWhere(tree, () => true).some(isCreatedNotice)).toBe(true);
      const plain = await asAccount(owner, () => sheet(customer.id));
      expect(findElementsWhere(plain, () => true).some(isCreatedNotice)).toBe(false);
    });

    it("answers not found for an unknown or malformed id", async () => {
      expect(await asAccount(owner, () => getAdminUser(UNKNOWN_ID))).toBeNull();
      await expectNotFoundDigest(asAccount(owner, () => sheet(UNKNOWN_ID)));
      await expectNotFoundDigest(asAccount(owner, () => sheet(MALFORMED_ID)));
    });

    it("tells staff accounts from customers", async () => {
      expect(await asAccount(owner, () => isStaffAccount(staffer.id))).toBe(true);
      expect(await asAccount(owner, () => isStaffAccount(customer.id))).toBe(false);
    });
  });

  describe("creating an account", () => {
    let owner: StaffFixture;
    let admin: StaffFixture;
    let creator: StaffFixture;

    beforeAll(async () => {
      owner = await createActor(OWNER_ROLE_ID);
      admin = await createActor(ADMIN_ROLE_ID);
      creator = await createActor(["users.create"]);
    });

    it("makes a customer with a generated password, shown once and found nowhere else, without asking the password", async () => {
      const { result, printed } = await captureConsole(() =>
        asAccount(owner, () => createUserAction(IDLE_FORM_STATE, newAccountForm("new-customer", { firstName: "Lan" }))),
      );
      expect(result).toMatchObject({ status: "success", data: { userId: expect.any(String), password: expect.any(String) } });
      const { userId, password: secret } = result.data ?? { userId: "", password: null };
      if (!secret) throw new Error("A generated password comes back once.");

      const row = await db.user.findUniqueOrThrow({
        where: { id: userId },
        select: {
          email: true,
          passwordHash: true,
          passwordChangeRequired: true,
          marketingOptIn: true,
          lastLoginAt: true,
          role: true,
          staffMembership: true,
        },
      });
      expect(row).toMatchObject({
        email: `new-customer@${domain}`,
        passwordChangeRequired: true,
        marketingOptIn: false,
        lastLoginAt: null,
        role: "CUSTOMER",
        staffMembership: null,
      });
      expect(await verifyPassword(secret, row.passwordHash)).toBe(true);
      expect(row.passwordHash).not.toContain(secret);

      const events = await eventsAbout(userId);
      expect(events).toEqual([
        {
          action: "user.created",
          outcome: "done",
          actorId: owner.id,
          actorRole: "Owner",
          targetEmail: `new-customer@${domain}`,
          details: { roleId: null, roleName: null, passwordMode: "generate" },
        },
      ]);
      const everyRowAboutIt = await db.accessEvent.findMany({ where: { OR: [{ targetId: userId }, { targetEmail: row.email }] } });
      expect(JSON.stringify(everyRowAboutIt)).not.toContain(secret);
      expect(JSON.stringify(result.values ?? null)).not.toContain(secret);
      expect(result.message).not.toContain(secret);
      expect(printed).not.toContain(secret);
    });

    it("refuses an email another account uses, as a conflict on the field", async () => {
      const input = userCreateSchema.parse({
        firstName: "Other",
        lastName: `dupe-${run}`,
        email: `NEW-CUSTOMER@${domain}`.toUpperCase(),
        roleId: "",
        passwordMode: "generate",
        password: "",
        passwordConfirm: "",
        currentPassword: "",
      });
      const result = await asAccount(owner, () => createUser(input));
      expect(result).toEqual({
        ok: false,
        error: {
          code: "CONFLICT",
          message: "Another account already uses this email.",
          fieldErrors: { email: ["Another account already uses this email."] },
        },
      });

      const state = await asAccount(owner, () =>
        createUserAction(IDLE_FORM_STATE, newAccountForm("new-customer", { passwordMode: "type", password: "a typed password", passwordConfirm: "a typed password" })),
      );
      expect(state).toMatchObject({ status: "error", fieldErrors: { email: ["Another account already uses this email."] } });
      expect(state.values).toMatchObject({ email: `new-customer@${domain}`, passwordMode: "type" });
      expect(JSON.stringify(state.values)).not.toContain("a typed password");
    });

    it("never echoes a password back with the form's errors", async () => {
      const state = await asAccount(owner, () =>
        createUserAction(
          IDLE_FORM_STATE,
          newAccountForm("new-differ", { passwordMode: "type", password: "first typed secret", passwordConfirm: "other typed secret", currentPassword: PASSWORD }),
        ),
      );
      expect(state).toMatchObject({ status: "error", fieldErrors: { passwordConfirm: ["The two passwords differ"] } });
      expect(Object.keys(state.values ?? {})).not.toEqual(expect.arrayContaining(["password"]));
      expect(JSON.stringify(state)).not.toMatch(/typed secret|users-test-/);
      expect(await db.user.count({ where: { email: `new-differ@${domain}` } })).toBe(0);
    });

    it("asks the password before making staff, then makes them with a typed password and opens their sheet", async () => {
      const typed = `typed-${run}-staff-password`;
      const fields = { roleId: SUPPORT_ROLE_ID, passwordMode: "type", password: typed, passwordConfirm: typed };
      const unconfirmed = await asAccount(owner, () => createUserAction(IDLE_FORM_STATE, newAccountForm("new-staff", fields)));
      expect(unconfirmed).toMatchObject({ status: "error", fieldErrors: { currentPassword: [STEP_UP_REQUIRED_MESSAGE] } });
      expect(await db.user.count({ where: { email: `new-staff@${domain}` } })).toBe(0);

      const redirected = await asAccount(owner, () =>
        createUserAction(IDLE_FORM_STATE, newAccountForm("new-staff", { ...fields, currentPassword: PASSWORD })),
      ).then(
        () => null,
        (error: { digest?: string }) => error,
      );
      const row = await db.user.findUniqueOrThrow({
        where: { email: `new-staff@${domain}` },
        select: { id: true, passwordHash: true, passwordChangeRequired: true, role: true, staffMembership: true },
      });
      expect(redirected?.digest).toContain(`;${routes.adminUser(row.id)}?created=1;`);
      expect(redirected?.digest).not.toContain(typed);
      expect(row).toMatchObject({
        passwordChangeRequired: true,
        role: "CUSTOMER",
        staffMembership: { roleId: SUPPORT_ROLE_ID, assignedById: owner.id },
      });
      expect(await verifyPassword(typed, row.passwordHash)).toBe(true);
      const events = await eventsAbout(row.id);
      expect(events).toEqual([
        expect.objectContaining({ action: "user.created", details: { roleId: SUPPORT_ROLE_ID, roleName: "Support", passwordMode: "type" } }),
      ]);
      expect(JSON.stringify(events)).not.toContain(typed);
    });

    it("gives the Owner role only from an Owner, and a role only below the actor's access", async () => {
      for (const roleId of [OWNER_ROLE_ID, ADMIN_ROLE_ID]) {
        const label = `new-above-${roleId}`;
        const state = await asAccount(admin, () =>
          createUserAction(IDLE_FORM_STATE, newAccountForm(label, { roleId, currentPassword: PASSWORD })),
        );
        expect(state.status).toBe("error");
        expect(state.message).toBe(roleId === OWNER_ROLE_ID ? DENY_MESSAGES.owner_only : DENY_MESSAGES.role_above_you);
        expect(await db.user.count({ where: { email: `${label}@${domain}` } })).toBe(0);
        const refusals = await db.accessEvent.findMany({ where: { targetEmail: `${label}@${domain}` }, select: { action: true, details: true } });
        expect(refusals).toEqual([
          { action: "access.refused", details: expect.objectContaining({ attempted: "user.created", reason: expect.any(String) }) },
        ]);
      }
    });

    it("makes staff only with users.assign_role as well", async () => {
      const staff = await asAccount(creator, () =>
        createUserAction(IDLE_FORM_STATE, newAccountForm("new-by-creator", { roleId: SUPPORT_ROLE_ID, currentPassword: PASSWORD })),
      );
      expect(staff.status).toBe("error");
      expect(staff.message).toMatch(/^Your role, /);
      expect(await db.user.count({ where: { email: `new-by-creator@${domain}` } })).toBe(0);

      const customer = await asAccount(creator, () => createUserAction(IDLE_FORM_STATE, newAccountForm("new-by-creator")));
      expect(customer.status).toBe("success");
    });

    it("offers the roles the actor may hand out, and preselects one only then", async () => {
      const asAdmin = await asAccount(admin, () => getUserFormOptions(SUPPORT_ROLE_ID));
      expect(asAdmin).toMatchObject({ canAssignRole: true, canCreateRole: true, preselectedRoleId: SUPPORT_ROLE_ID });
      expect(asAdmin.roles[0]).toMatchObject({ id: OWNER_ROLE_ID, isOwner: true, blockedReason: "Above your access" });
      expect(asAdmin.roles.find((role) => role.id === SUPPORT_ROLE_ID)).toMatchObject({ blockedReason: null });
      expect((await asAccount(admin, () => getUserFormOptions(OWNER_ROLE_ID))).preselectedRoleId).toBeNull();

      const asCreator = await asAccount(creator, () => getUserFormOptions(SUPPORT_ROLE_ID));
      expect(asCreator).toEqual({ roles: [], canAssignRole: false, canCreateRole: false, preselectedRoleId: null });

      const tree = await asAccount(admin, () => NewAccount({ searchParams: Promise.resolve({ roleId: SUPPORT_ROLE_ID }) }));
      expect(findElements(tree, NewAccountForm)[0]?.props.options).toMatchObject({ preselectedRoleId: SUPPORT_ROLE_ID });
    });
  });

  describe("changing a role", () => {
    let owner: StaffFixture;
    let admin: StaffFixture;
    /** orders.view only; and orders.view with products and appearance on top. */
    let smallRole = { id: "", name: "" };
    let bigRole = { id: "", name: "" };
    let mover: { id: string; email: string; firstName: string; lastName: string };

    const roleOf = (userId: string) => db.staffMember.findUnique({ where: { userId }, select: { roleId: true, assignedById: true } });
    const legacyRoleOf = async (userId: string) => (await db.user.findUniqueOrThrow({ where: { id: userId }, select: { role: true } })).role;

    beforeAll(async () => {
      owner = await createActor(OWNER_ROLE_ID);
      admin = await createActor(ADMIN_ROLE_ID);
      const small = await createStaff(["orders.view"]);
      const big = await createStaff(["orders.view", "products.view", "appearance.edit"]);
      smallRole = await db.staffRole.findUniqueOrThrow({ where: { id: small.roleId }, select: { id: true, name: true } });
      bigRole = await db.staffRole.findUniqueOrThrow({ where: { id: big.roleId }, select: { id: true, name: true } });
      mover = await createAccount("role-mover");
      await signedIn(mover.id, 2);
      await db.appearanceDraft.create({ data: { userId: mover.id, value: {} } });
    });

    it("asks the password to raise access, then keeps the account signed in and records the change", async () => {
      const unconfirmed = await changeRoleAs(owner, roleForm(mover.id, bigRole.id, null));
      expect(unconfirmed).toMatchObject({ status: "error", fieldErrors: { currentPassword: [STEP_UP_REQUIRED_MESSAGE] } });
      expect(await roleOf(mover.id)).toBeNull();

      const state = await changeRoleAs(owner, roleForm(mover.id, bigRole.id, null, PASSWORD));
      expect(state).toEqual({ status: "success", message: `${nameOf(mover)} now holds the ${bigRole.name} role.` });
      expect(await roleOf(mover.id)).toEqual({ roleId: bigRole.id, assignedById: owner.id });
      // Gaining keys applies on the next request: nobody is signed out.
      expect(await sessionsOf(mover.id)).toBe(2);
      expect(await legacyRoleOf(mover.id)).toBe("CUSTOMER");
      expect(expiredTag(mover.id)).toBe(true);
      expect(cacheCalls.some((call) => call.fn === "refresh")).toBe(true);

      const events = await eventsAbout(mover.id);
      expect(events.at(-1)).toEqual({
        action: "user.role_changed",
        outcome: "done",
        actorId: owner.id,
        actorRole: "Owner",
        targetEmail: mover.email,
        details: { from: null, to: { id: bigRole.id, name: bigRole.name }, sessionsEnded: 0, via: "admin" },
      });
    });

    it("refuses a change made on a stale page, and one to the role it holds", async () => {
      const stale = await changeRoleAs(owner, roleForm(mover.id, smallRole.id, null));
      expect(stale).toMatchObject({ status: "error", message: DENY_MESSAGES.stale });
      const same = await changeRoleAs(owner, roleForm(mover.id, bigRole.id, bigRole.id));
      expect(same).toMatchObject({ status: "error", fieldErrors: { roleId: ["They already hold this role. Choose another one."] } });
      expect(await roleOf(mover.id)).toMatchObject({ roleId: bigRole.id });
      expect(await sessionsOf(mover.id)).toBe(2);
      expect((await eventsAbout(mover.id)).at(-1)).toMatchObject({
        action: "access.refused",
        details: { attempted: "user.role_changed", reason: "stale" },
      });
      expect(expiredTag(mover.id)).toBe(false);
    });

    it("signs the account out and drops its appearance draft when it loses keys, without asking the password", async () => {
      const state = await changeRoleAs(owner, roleForm(mover.id, smallRole.id, bigRole.id));
      expect(state).toEqual({
        status: "success",
        message: `${nameOf(mover)} now holds the ${smallRole.name} role. They are signed out everywhere.`,
      });
      expect(await sessionsOf(mover.id)).toBe(0);
      expect(await db.appearanceDraft.count({ where: { userId: mover.id } })).toBe(0);
      expect((await eventsAbout(mover.id)).at(-1)?.details).toEqual({
        from: { id: bigRole.id, name: bigRole.name },
        to: { id: smallRole.id, name: smallRole.name },
        sessionsEnded: 2,
        via: "admin",
      });
    });

    it("keeps the legacy role in step: an Owner, then a customer again", async () => {
      expect((await changeRoleAs(owner, roleForm(mover.id, OWNER_ROLE_ID, smallRole.id, PASSWORD))).status).toBe("success");
      expect(await legacyRoleOf(mover.id)).toBe("ADMIN");
      // Leaving the Owner role asks the password too.
      const unconfirmed = await changeRoleAs(owner, roleForm(mover.id, null, OWNER_ROLE_ID));
      expect(unconfirmed.fieldErrors?.currentPassword).toEqual([STEP_UP_REQUIRED_MESSAGE]);
      const removed = await changeRoleAs(owner, roleForm(mover.id, null, OWNER_ROLE_ID, PASSWORD));
      expect(removed).toMatchObject({ status: "success", message: `${nameOf(mover)} no longer holds a staff role.` });
      expect(await roleOf(mover.id)).toBeNull();
      expect(await legacyRoleOf(mover.id)).toBe("CUSTOMER");
    });

    it("lets a role below the Owner act only below its access, and records each refusal", async () => {
      const peer = await createAccount("role-peer", { roleId: ADMIN_ROLE_ID });
      const climber = await createAccount("role-climber");
      const anOwner = await createAccount("role-owner", { roleId: OWNER_ROLE_ID });
      const attempts: Array<[string, FormData, string]> = [
        [peer.id, roleForm(peer.id, SUPPORT_ROLE_ID, ADMIN_ROLE_ID), "outranked"],
        [climber.id, roleForm(climber.id, ADMIN_ROLE_ID, null, PASSWORD), "role_above_you"],
        [climber.id, roleForm(climber.id, OWNER_ROLE_ID, null, PASSWORD), "owner_only"],
        [anOwner.id, roleForm(anOwner.id, SUPPORT_ROLE_ID, OWNER_ROLE_ID, PASSWORD), "owner_only"],
      ];
      for (const [targetId, form, reason] of attempts) {
        resetCacheCalls();
        const state = await changeRoleAs(admin, form);
        expect(state).toMatchObject({ status: "error", message: DENY_MESSAGES[reason as keyof typeof DENY_MESSAGES] });
        // A refusal by the rules re-renders the page; the account's session read stays.
        expect(expiredTag(targetId)).toBe(false);
        expect((await eventsAbout(targetId)).at(-1)).toMatchObject({
          action: "access.refused",
          actorId: admin.id,
          details: { attempted: "user.role_changed", reason },
        });
      }
      expect(await roleOf(peer.id)).toMatchObject({ roleId: ADMIN_ROLE_ID });
      expect(await roleOf(climber.id)).toBeNull();
      expect(await roleOf(anOwner.id)).toMatchObject({ roleId: OWNER_ROLE_ID });

      // Below its access is fine.
      expect((await changeRoleAs(admin, roleForm(climber.id, SUPPORT_ROLE_ID, null, PASSWORD))).status).toBe("success");
    });

    it("shows the changes on the account's sheet as the audit log does, linked to the log", async () => {
      const user = await asAccount(owner, () => getAdminUser(mover.id));
      const latest = user?.recentEvents?.[0];
      expect(latest).toMatchObject({ action: "user.role_changed", outcome: "done", target: { id: mover.id, exists: true } });
      expect(latest?.details?.facts.length).toBeGreaterThan(0);
      expect(user?.recentEvents?.some((event) => event.outcome === "refused")).toBe(true);

      if (!user) throw new Error("The sheet reads the account.");
      const panel = RecentChangesPanel({ user, id: "recent", index: 1 });
      expect(findElements(panel, AuditEventDetails)).toHaveLength(user.recentEvents?.length ?? 0);
      const [seeAll] = findElements(panel, TextLink);
      expect(seeAll?.props.href).toBe(AUDIT_LIST.href(AUDIT_LIST.parse({}), { q: mover.email }));
    });

    it("answers not found for an unknown account and refuses a malformed id", async () => {
      const unknown = await asAccount(owner, () =>
        changeUserRole({ userId: UNKNOWN_ID, roleId: null, expectedRoleId: null, currentPassword: "" }),
      );
      expect(unknown).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
      const malformed = await changeRoleAs(owner, roleForm(MALFORMED_ID, null, null));
      expect(malformed).toMatchObject({ status: "error", fieldErrors: { userId: [expect.any(String)] } });
    });
  });

  describe("disabling and enabling sign-in", () => {
    let owner: StaffFixture;
    let sleeper: { id: string; email: string; firstName: string; lastName: string };

    beforeAll(async () => {
      owner = await createActor(OWNER_ROLE_ID);
      sleeper = await createAccount("status-sleeper");
      await signedIn(sleeper.id, 2);
      await addResetLinkAndDraft(sleeper.id, "sleeper");
    });

    it("disables a customer at once: sessions, reset links and draft go in the same change", async () => {
      const result = await asAccount(owner, () => disableUserAction(sleeper.id));
      expect(result).toEqual({
        ok: true,
        data: { name: nameOf(sleeper), sessionsEnded: 2 },
        message: `${nameOf(sleeper)} can no longer sign in.`,
      });
      const row = await db.user.findUniqueOrThrow({ where: { id: sleeper.id }, select: { disabledAt: true } });
      expect(row.disabledAt).not.toBeNull();
      expect(await sessionsOf(sleeper.id)).toBe(0);
      expect(await db.passwordResetToken.count({ where: { userId: sleeper.id } })).toBe(0);
      expect(await db.appearanceDraft.count({ where: { userId: sleeper.id } })).toBe(0);
      expect(expiredTag(sleeper.id)).toBe(true);
      expect((await eventsAbout(sleeper.id)).at(-1)).toMatchObject({ action: "user.disabled", details: { sessionsEnded: 2 } });
    });

    it("says so when the account is already disabled, and records nothing", async () => {
      const before = (await eventsAbout(sleeper.id)).length;
      const result = await asAccount(owner, () => disableUserAction(sleeper.id));
      expect(result).toEqual({ ok: false, error: { code: "CONFLICT", message: "This account is already disabled." } });
      expect(await eventsAbout(sleeper.id)).toHaveLength(before);
      expect(expiredTag(sleeper.id)).toBe(false);
    });

    it("enables it again behind the password, with no session back", async () => {
      const unconfirmed = await asAccount(owner, () => enableUserAction(sleeper.id));
      expect(unconfirmed).toMatchObject({ ok: false, error: { code: "VALIDATION", message: STEP_UP_REQUIRED_MESSAGE } });

      const result = await asAccount(owner, () => enableUserAction(sleeper.id, { password: PASSWORD }));
      expect(result).toMatchObject({ ok: true, message: `${nameOf(sleeper)} can sign in again.` });
      const row = await db.user.findUniqueOrThrow({ where: { id: sleeper.id }, select: { disabledAt: true } });
      expect(row.disabledAt).toBeNull();
      expect(await sessionsOf(sleeper.id)).toBe(0);
      expect((await eventsAbout(sleeper.id)).at(-1)).toMatchObject({ action: "user.enabled", details: {} });

      const again = await asAccount(owner, () => enableUserAction(sleeper.id, { password: PASSWORD }));
      expect(again).toEqual({ ok: false, error: { code: "CONFLICT", message: "This account can already sign in." } });
    });

    it("asks the password to disable an Owner, and keeps the legacy role in step", async () => {
      const anOwner = await createAccount("status-owner", { roleId: OWNER_ROLE_ID });
      const unconfirmed = await asAccount(owner, () => disableUserAction(anOwner.id));
      expect(unconfirmed).toMatchObject({ ok: false, error: { code: "VALIDATION" } });

      expect(await asAccount(owner, () => disableUserAction(anOwner.id, { password: PASSWORD }))).toMatchObject({ ok: true });
      expect((await db.user.findUniqueOrThrow({ where: { id: anOwner.id }, select: { role: true } })).role).toBe("CUSTOMER");
      expect(await asAccount(owner, () => enableUserAction(anOwner.id, { password: PASSWORD }))).toMatchObject({ ok: true });
      expect((await db.user.findUniqueOrThrow({ where: { id: anOwner.id }, select: { role: true } })).role).toBe("ADMIN");
    });
  });

  describe("resetting a password", () => {
    let owner: StaffFixture;
    let forgetful: { id: string; email: string; firstName: string; lastName: string };
    const resetForm = (fields: Record<string, string>) =>
      formOf({ userId: forgetful.id, passwordMode: "generate", password: "", passwordConfirm: "", currentPassword: "", ...fields });

    beforeAll(async () => {
      owner = await createActor(OWNER_ROLE_ID);
      forgetful = await createAccount("reset-forgetful");
      await signedIn(forgetful.id, 2);
      await addResetLinkAndDraft(forgetful.id, "forgetful");
    });

    it("always asks the password", async () => {
      const state = await asAccount(owner, () => resetUserPasswordAction(IDLE_FORM_STATE, resetForm({})));
      expect(state).toMatchObject({ status: "error", fieldErrors: { currentPassword: [STEP_UP_REQUIRED_MESSAGE] } });
      expect(await sessionsOf(forgetful.id)).toBe(2);
    });

    it("sets a generated password, shown once, and ends the sessions and reset links", async () => {
      const { result: state, printed } = await captureConsole(() =>
        asAccount(owner, () => resetUserPasswordAction(IDLE_FORM_STATE, resetForm({ currentPassword: PASSWORD }))),
      );
      expect(state).toMatchObject({
        status: "success",
        message: `${nameOf(forgetful)}'s password is reset. They are signed out everywhere.`,
        data: { userId: forgetful.id, password: expect.any(String) },
      });
      const secret = state.data?.password ?? "";
      const row = await db.user.findUniqueOrThrow({
        where: { id: forgetful.id },
        select: { passwordHash: true, passwordChangeRequired: true },
      });
      expect(await verifyPassword(secret, row.passwordHash)).toBe(true);
      expect(row.passwordChangeRequired).toBe(true);
      expect(await sessionsOf(forgetful.id)).toBe(0);
      expect(await db.passwordResetToken.count({ where: { userId: forgetful.id } })).toBe(0);
      expect(expiredTag(forgetful.id)).toBe(true);

      const events = await eventsAbout(forgetful.id);
      expect(events.at(-1)).toMatchObject({ action: "user.password_reset", details: { mode: "generate", via: "admin" } });
      expect(JSON.stringify(events)).not.toContain(secret);
      expect(state.message).not.toContain(secret);
      expect(state.values).toBeUndefined();
      expect(printed).not.toContain(secret);
    });

    it("sets a typed password without sending it back", async () => {
      const typed = `typed-${run}-reset-password`;
      const state = await asAccount(owner, () =>
        resetUserPasswordAction(IDLE_FORM_STATE, resetForm({ passwordMode: "type", password: typed, passwordConfirm: typed, currentPassword: PASSWORD })),
      );
      expect(state).toMatchObject({ status: "success", data: { userId: forgetful.id, password: null } });
      expect(JSON.stringify(state)).not.toContain(typed);
      const row = await db.user.findUniqueOrThrow({ where: { id: forgetful.id }, select: { passwordHash: true } });
      expect(await verifyPassword(typed, row.passwordHash)).toBe(true);
      expect((await eventsAbout(forgetful.id)).at(-1)?.details).toEqual({ mode: "type", via: "admin" });
    });
  });

  describe("signing an account out everywhere", () => {
    it("ends the live sessions, counts only those, and records it", async () => {
      const owner = await createActor(OWNER_ROLE_ID);
      const roamer = await createAccount("signout-roamer");
      await signedIn(roamer.id, 2);
      await db.session.create({
        data: { tokenHash: `users-${run}-roamer-expired`, userId: roamer.id, expiresAt: daysAgo(1), lastSeenAt: daysAgo(2) },
      });

      const result = await asAccount(owner, () => signOutUserEverywhereAction(roamer.id));
      expect(result).toEqual({ ok: true, data: { signedOut: 2 }, message: `${nameOf(roamer)} is signed out of 2 devices.` });
      expect(await sessionsOf(roamer.id)).toBe(0);
      expect(expiredTag(roamer.id)).toBe(true);
      expect((await eventsAbout(roamer.id)).at(-1)).toMatchObject({
        action: "user.signed_out",
        actorId: owner.id,
        details: { sessionsEnded: 2, via: "users" },
      });

      const again = await asAccount(owner, () => signOutUserEverywhereAction(roamer.id));
      expect(again).toMatchObject({ ok: true, data: { signedOut: 0 }, message: `${nameOf(roamer)} was not signed in anywhere.` });
      const malformed = await asAccount(owner, () => signOutUserEverywhereAction(MALFORMED_ID));
      expect(malformed).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
    });
  });

  describe("deleting an account", () => {
    let owner: StaffFixture;
    let leaver: { id: string; email: string; firstName: string; lastName: string };

    beforeAll(async () => {
      owner = await createActor(OWNER_ROLE_ID);
      leaver = await createAccount("delete-leaver");
      await signedIn(leaver.id, 1);
      await createOrder(leaver.id, "leaver");
      await db.review.create({
        data: {
          productId,
          userId: leaver.id,
          authorName: "Leaver",
          rating: 5,
          title: `Review ${run}`,
          body: "Written by an integration test.",
          status: ReviewStatus.PUBLISHED,
        },
      });
      await db.appearanceDraft.create({ data: { userId: leaver.id, value: {} } });
    });

    it("asks for the email typed exactly, then the password", async () => {
      const mistyped = await asAccount(owner, () => deleteUserAction(leaver.id, { confirmation: "someone@else.example", password: PASSWORD }));
      expect(mistyped).toEqual({
        ok: false,
        error: { code: "VALIDATION", message: CONFIRM_EMAIL_MESSAGE, fieldErrors: { confirmEmail: [CONFIRM_EMAIL_MESSAGE] } },
      });
      const unconfirmed = await asAccount(owner, () => deleteUserAction(leaver.id, { confirmation: leaver.email }));
      expect(unconfirmed).toMatchObject({ ok: false, error: { code: "VALIDATION", message: STEP_UP_REQUIRED_MESSAGE } });
      expect(await db.user.count({ where: { id: leaver.id } })).toBe(1);
    });

    it("deletes a customer: orders and reviews stay unlinked, the draft goes, the trail keeps the record", async () => {
      const result = await asAccount(owner, () =>
        deleteUserAction(leaver.id, { confirmation: ` ${leaver.email.toUpperCase()} `, password: PASSWORD }),
      );
      expect(result).toEqual({
        ok: true,
        data: { name: nameOf(leaver), orders: 1, reviews: 1 },
        message: `${nameOf(leaver)}'s account is deleted.`,
      });
      expect(await db.user.count({ where: { id: leaver.id } })).toBe(0);
      const order = await db.order.findUniqueOrThrow({ where: { number: `IU-${run}-leaver`.toUpperCase() }, select: { userId: true } });
      expect(order.userId).toBeNull();
      expect(await db.review.count({ where: { title: `Review ${run}`, userId: null } })).toBe(1);
      expect(await db.appearanceDraft.count({ where: { userId: leaver.id } })).toBe(0);
      expect(await sessionsOf(leaver.id)).toBe(0);
      expect(expiredTag(leaver.id)).toBe(true);
      expect((await eventsAbout(leaver.id)).at(-1)).toMatchObject({
        action: "user.deleted",
        targetEmail: leaver.email,
        details: { orders: 1, reviews: 1 },
      });
    });

    it("refuses a staff account: the role is removed first, under the role rules", async () => {
      const staffer = await createAccount("delete-staff", { roleId: SUPPORT_ROLE_ID });
      const result = await asAccount(owner, () => deleteUserAction(staffer.id, { confirmation: staffer.email, password: PASSWORD }));
      expect(result).toEqual({ ok: false, error: { code: "FORBIDDEN", message: DENY_MESSAGES.remove_role_first } });
      expect(await db.user.count({ where: { id: staffer.id } })).toBe(1);
      expect((await eventsAbout(staffer.id)).at(-1)).toMatchObject({
        action: "access.refused",
        details: { attempted: "user.deleted", reason: "remove_role_first" },
      });
    });
  });

  describe("acting on one's own account", () => {
    it("refuses every account action on the actor's own account and changes nothing", async () => {
      const self = await createActor(OWNER_ROLE_ID);
      // Signed in first, so the count below is the browser's own session.
      await asAccount(self, async () => undefined);
      const sessionsBefore = await sessionsOf(self.id);
      expect(sessionsBefore).toBe(1);

      const role = await asAccount(self, () => changeUserRoleAction(IDLE_FORM_STATE, roleForm(self.id, SUPPORT_ROLE_ID, OWNER_ROLE_ID, PASSWORD)));
      expect(role).toMatchObject({ status: "error", message: DENY_MESSAGES.self });
      const reset = await asAccount(self, () =>
        resetUserPasswordAction(
          IDLE_FORM_STATE,
          formOf({ userId: self.id, passwordMode: "generate", password: "", passwordConfirm: "", currentPassword: PASSWORD }),
        ),
      );
      expect(reset).toMatchObject({ status: "error", message: DENY_MESSAGES.self });
      for (const result of [
        await asAccount(self, () => disableUserAction(self.id, { password: PASSWORD })),
        await asAccount(self, () => signOutUserEverywhereAction(self.id)),
        await asAccount(self, () => deleteUserAction(self.id, { confirmation: self.email, password: PASSWORD })),
      ]) {
        expect(result).toEqual({ ok: false, error: { code: "FORBIDDEN", message: DENY_MESSAGES.self } });
      }

      const row = await db.user.findUniqueOrThrow({
        where: { id: self.id },
        select: { disabledAt: true, passwordHash: true, staffMembership: { select: { roleId: true } } },
      });
      expect(row).toEqual({ disabledAt: null, passwordHash, staffMembership: { roleId: OWNER_ROLE_ID } });
      expect(await sessionsOf(self.id)).toBe(sessionsBefore);
      expect(cacheCalls.filter((call) => call.fn === "updateTag")).toEqual([]);
    });
  });

  describe("the password question", () => {
    it("records a wrong password as a refusal and stops after ten checks", { timeout: 60_000 }, async () => {
      const stepper = await createActor(OWNER_ROLE_ID);
      const target = await createAccount("stepup-target");
      const hashBefore = (await db.user.findUniqueOrThrow({ where: { id: target.id }, select: { passwordHash: true } })).passwordHash;
      const reset = (currentPassword: string) =>
        asAccount(stepper, () => resetUserPassword({ userId: target.id, passwordMode: "generate", password: null, currentPassword }));

      for (let attempt = 1; attempt <= 10; attempt += 1) {
        expect(await reset("not my password")).toEqual({
          ok: false,
          error: { code: "VALIDATION", message: DENY_MESSAGES.wrong_password, fieldErrors: { currentPassword: ["That is not your password."] } },
        });
      }
      // The right password, too late: the budget of checks is spent.
      expect(await reset(PASSWORD)).toMatchObject({ ok: false, error: { code: "RATE_LIMITED" } });

      const after = await db.user.findUniqueOrThrow({ where: { id: target.id }, select: { passwordHash: true } });
      expect(after.passwordHash).toBe(hashBefore);
      const events = await eventsAbout(target.id);
      expect(events).toHaveLength(10);
      for (const event of events) {
        expect(event).toMatchObject({
          action: "access.refused",
          actorId: stepper.id,
          details: { attempted: "user.password_reset", reason: "wrong_password" },
        });
      }
      expect(JSON.stringify(events)).not.toContain("not my password");
    });
  });

  describe("a role's members panel", () => {
    let owner: StaffFixture;
    let admin: StaffFixture;
    let looker: StaffFixture;
    let role = { id: "", name: "" };
    let holder: StaffFixture;
    const people = {
      customer: { id: "", email: "", firstName: "", lastName: "" },
      staffer: { id: "", email: "", firstName: "", lastName: "" },
      peer: { id: "" },
      anOwner: { id: "" },
    };
    const search = (actor: StaffFixture, roleId: string, q: string) =>
      asAccount(actor, () => searchRoleCandidatesAction(roleId, IDLE_FORM_STATE, formOf({ q })));

    beforeAll(async () => {
      owner = await createActor(OWNER_ROLE_ID);
      admin = await createActor(ADMIN_ROLE_ID);
      // The actor matches the search too, and is never offered.
      await db.user.update({ where: { id: admin.id }, data: { lastName: `member-actor-${run}` } });
      looker = await createActor(["roles.view"]);
      holder = await createStaff(["orders.view"]);
      role = await db.staffRole.findUniqueOrThrow({ where: { id: holder.roleId }, select: { id: true, name: true } });
      await db.user.update({ where: { id: holder.id }, data: { lastName: `member-holder-${run}` } });
      people.customer = await createAccount("member-customer", { firstName: "Ari" });
      people.staffer = await createAccount("member-staffer", { firstName: "Bea", roleId: SUPPORT_ROLE_ID });
      people.peer = await createAccount("member-peer", { firstName: "Cal", roleId: ADMIN_ROLE_ID });
      people.anOwner = await createAccount("member-owner", { firstName: "Dot", roleId: OWNER_ROLE_ID });
      await signedIn(people.customer.id, 1);
    });

    it("lists the members, with who gave them the role, and offers removal", async () => {
      const data = await asAccount(owner, () => getRoleMembers(role.id));
      expect(data).toMatchObject({
        roleId: role.id,
        roleName: role.name,
        count: 1,
        canOpenAccounts: true,
        canAddMembers: true,
        readOnlyReason: null,
      });
      expect(data?.members).toEqual([
        expect.objectContaining({ id: holder.id, assignedBy: null, status: "active", remove: { enabled: true, stepUp: false } }),
      ]);
    });

    it("finds accounts that could be given the role: never the actor, its members or anyone not below the actor", async () => {
      const asOwner = await search(owner, role.id, `member ${run}`);
      expect(asOwner.status).toBe("success");
      expect(asOwner.data?.map((candidate) => candidate.id)).toEqual([
        people.customer.id,
        people.staffer.id,
        people.peer.id,
        people.anOwner.id,
        admin.id,
      ]);

      const asAdmin = await search(admin, role.id, `member ${run}`);
      expect(asAdmin.data).toEqual([
        {
          id: people.customer.id,
          name: nameOf(people.customer),
          email: people.customer.email,
          status: "active",
          currentRole: null,
          stepUp: true,
          endsSessions: false,
        },
        expect.objectContaining({ id: people.staffer.id, currentRole: { id: SUPPORT_ROLE_ID, name: "Support" }, endsSessions: true }),
      ]);
      expect(asAdmin.values).toEqual({ q: `member ${run}` });

      const tooShort = await search(admin, role.id, "m");
      expect(tooShort).toMatchObject({ status: "error", fieldErrors: { q: [expect.any(String)] } });
    });

    it("adds a member through the role change, with its password question, and removes them again", async () => {
      const unconfirmed = await changeRoleAs(admin, roleForm(people.customer.id, role.id, null));
      expect(unconfirmed.fieldErrors?.currentPassword).toEqual([STEP_UP_REQUIRED_MESSAGE]);

      const added = await changeRoleAs(admin, roleForm(people.customer.id, role.id, null, PASSWORD));
      expect(added).toEqual({ status: "success", message: `${nameOf(people.customer)} now holds the ${role.name} role.` });
      const data = await asAccount(admin, () => getRoleMembers(role.id));
      expect(data?.count).toBe(2);
      expect(data?.members?.find((member) => member.id === people.customer.id)).toMatchObject({
        assignedBy: { id: admin.id, name: `${admin.firstName} member-actor-${run}` },
        remove: { enabled: true, stepUp: false },
      });
      expect(await sessionsOf(people.customer.id)).toBe(1);

      // "Remove from role" posts the same change, to no staff role, from the role the panel showed.
      const removed = await asAccount(admin, () =>
        changeUserRoleAction(IDLE_FORM_STATE, roleForm(people.customer.id, null, role.id)),
      );
      expect(removed).toEqual({
        status: "success",
        message: `${nameOf(people.customer)} no longer holds a staff role. They are signed out everywhere.`,
      });
      expect(await sessionsOf(people.customer.id)).toBe(0);
      expect((await asAccount(admin, () => getRoleMembers(role.id)))?.count).toBe(1);
      const changes = (await eventsAbout(people.customer.id)).filter((event) => event.action === "user.role_changed");
      expect(changes.map((event) => event.details)).toEqual([
        { from: null, to: { id: role.id, name: role.name }, sessionsEnded: 0, via: "admin" },
        { from: { id: role.id, name: role.name }, to: null, sessionsEnded: 1, via: "admin" },
      ]);
    });

    it("is read-only for the Owner role unless the actor is an Owner, and for a role not below the actor", async () => {
      const ownerRole = await asAccount(admin, () => getRoleMembers(OWNER_ROLE_ID));
      expect(ownerRole).toMatchObject({ canAddMembers: false, readOnlyReason: DENY_MESSAGES.owner_only });
      expect(ownerRole?.members?.every((member) => member.remove === "hidden")).toBe(true);
      const ownRank = await asAccount(admin, () => getRoleMembers(ADMIN_ROLE_ID));
      expect(ownRank).toMatchObject({ canAddMembers: false, readOnlyReason: expect.stringMatching(/not below yours/) });

      const refused = await search(admin, OWNER_ROLE_ID, `member ${run}`);
      expect(refused).toMatchObject({ status: "error", message: DENY_MESSAGES.owner_only });
      expect(refused.data).toBeUndefined();

      const asOwner = await asAccount(owner, () => getRoleMembers(OWNER_ROLE_ID));
      expect(asOwner).toMatchObject({ canAddMembers: true, readOnlyReason: null });
      // The Owner's own row: removing it is refused, with the reason.
      expect(asOwner?.members?.find((member) => member.id === owner.id)?.remove).toEqual({
        enabled: false,
        reason: DENY_MESSAGES.self,
      });
    });

    it("shows the count alone without users.view, and nothing without roles.view", async () => {
      expect(await asAccount(looker, () => getRoleMembers(role.id))).toMatchObject({
        count: 1,
        members: null,
        canOpenAccounts: false,
        canAddMembers: false,
        readOnlyReason: null,
      });
      const outsider = await createStaff(["users.view", "users.assign_role"]);
      expect(await asAccount(outsider, () => getRoleMembers(role.id))).toBeNull();
      expect(await asAccount(owner, () => getRoleMembers(UNKNOWN_ID))).toBeNull();
      expect(await asAccount(outsider, () => RoleMembers({ roleId: role.id }))).toBeNull();
    });

    it("renders the panel with its controls only where the actor may use them", async () => {
      const managed = await asAccount(owner, () => RoleMembers({ roleId: role.id, index: 3 }));
      expect(findElements(managed, AddMemberButton)).toHaveLength(1);
      const [table] = findElements(managed, DataTable);
      expect((table?.props.rows as Array<{ id: string }>).map((row) => row.id)).toEqual([holder.id]);

      const readOnly = await asAccount(admin, () => RoleMembers({ roleId: OWNER_ROLE_ID }));
      expect(findElements(readOnly, AddMemberButton)).toEqual([]);
      expect(textsOf(readOnly)).toContain(DENY_MESSAGES.owner_only);

      const countOnly = await asAccount(looker, () => RoleMembers({ roleId: role.id }));
      expect(findElements(countOnly, DataTable)).toEqual([]);
      expect(textsOf(countOnly)).toContain("1 account holds this role.");
    });
  });

  describe("who may see accounts and change them", () => {
    const targets = {
      customer: { id: "" },
      disable: { id: "" },
      enable: { id: "" },
      role: { id: "" },
      reset: { id: "" },
      signOut: { id: "" },
      del: { id: "", email: "" },
    };
    let roleBelowAssigner = "";
    const statusOf = (userId: string) =>
      db.user.findUnique({
        where: { id: userId },
        select: { disabledAt: true, passwordHash: true, staffMembership: { select: { roleId: true } } },
      });

    beforeAll(async () => {
      targets.customer = await createAccount("guard-customer");
      targets.disable = await createAccount("guard-disable");
      targets.enable = await createAccount("guard-enable", { disabled: true });
      targets.role = await createAccount("guard-role");
      targets.reset = await createAccount("guard-reset");
      targets.signOut = await createAccount("guard-signout");
      targets.del = await createAccount("guard-delete");
      await signedIn(targets.signOut.id, 1);
      // users.view alone: strictly below exactly(users.assign_role), so the allowed search goes through.
      roleBelowAssigner = (await createStaff(["users.view"])).roleId;
    });

    const created = (label: string) => db.user.count({ where: { email: `${label}@${domain}` } });

    describeGuardRows(
      [
        {
          name: "createUserAction",
          kind: "action",
          needs: "users.create",
          run: () => createUserAction(IDLE_FORM_STATE, newAccountForm("guard-new-action")),
          state: () => created("guard-new-action"),
        },
        {
          name: "changeUserRoleAction",
          kind: "action",
          needs: "users.assign_role",
          run: () => changeUserRoleAction(IDLE_FORM_STATE, roleForm(targets.role.id, null, null)),
          state: () => statusOf(targets.role.id),
        },
        {
          name: "disableUserAction",
          kind: "action",
          needs: "users.disable",
          run: () => disableUserAction(targets.disable.id),
          state: () => statusOf(targets.disable.id),
        },
        {
          name: "enableUserAction",
          kind: "action",
          needs: "users.disable",
          run: () => enableUserAction(targets.enable.id),
          state: () => statusOf(targets.enable.id),
        },
        {
          name: "resetUserPasswordAction",
          kind: "action",
          needs: "users.reset_password",
          run: () =>
            resetUserPasswordAction(
              IDLE_FORM_STATE,
              formOf({ userId: targets.reset.id, passwordMode: "generate", password: "", passwordConfirm: "", currentPassword: "" }),
            ),
          state: () => statusOf(targets.reset.id),
        },
        {
          name: "signOutUserEverywhereAction",
          kind: "action",
          needs: "users.sign_out",
          run: () => signOutUserEverywhereAction(targets.signOut.id),
          state: () => sessionsOf(targets.signOut.id),
        },
        {
          name: "deleteUserAction",
          kind: "action",
          needs: "users.delete",
          run: () => deleteUserAction(targets.del.id, { confirmation: targets.del.email }),
          state: () => statusOf(targets.del.id),
        },
        {
          name: "searchRoleCandidatesAction",
          kind: "action",
          needs: "users.assign_role",
          run: () => searchRoleCandidatesAction(roleBelowAssigner, IDLE_FORM_STATE, formOf({ q: `guard ${run}` })),
        },
        {
          name: "createUser",
          kind: "service",
          needs: "users.create",
          run: () =>
            createUser({
              firstName: "New",
              lastName: `guard-new-service-${run}`,
              email: `guard-new-service@${domain}`,
              roleId: null,
              passwordMode: "generate",
              password: null,
              currentPassword: "",
            }),
          state: () => created("guard-new-service"),
        },
        {
          name: "changeUserRole",
          kind: "service",
          needs: "users.assign_role",
          run: () => changeUserRole({ userId: targets.role.id, roleId: null, expectedRoleId: null, currentPassword: "" }),
          state: () => statusOf(targets.role.id),
        },
        {
          name: "setUserDisabled",
          kind: "service",
          needs: "users.disable",
          run: () => setUserDisabled({ userId: targets.customer.id, currentPassword: "" }, false),
          state: () => statusOf(targets.customer.id),
        },
        {
          name: "resetUserPassword",
          kind: "service",
          needs: "users.reset_password",
          run: () => resetUserPassword({ userId: targets.reset.id, passwordMode: "generate", password: null, currentPassword: "" }),
          state: () => statusOf(targets.reset.id),
        },
        {
          name: "signOutUserEverywhere",
          kind: "service",
          needs: "users.sign_out",
          // Not the guard rows' customer: signing it out would sign out the browser that tries the rows.
          run: () => signOutUserEverywhere(targets.signOut.id),
        },
        {
          name: "deleteUser",
          kind: "service",
          needs: "users.delete",
          run: () => deleteUser({ userId: targets.del.id, confirmEmail: targets.del.email, currentPassword: "" }),
          state: () => statusOf(targets.del.id),
        },
        { name: "listAdminUsers", kind: "read", needs: "users.view", run: () => listAdminUsers(USER_LIST.parse({ q: run })) },
        { name: "listUserRoleFilterOptions", kind: "read", needs: "users.view", run: () => listUserRoleFilterOptions() },
        { name: "getUserFigures", kind: "read", needs: "users.view", run: () => getUserFigures() },
        { name: "getAdminUser", kind: "read", needs: "users.view", run: () => getAdminUser(targets.customer.id) },
        { name: "isStaffAccount", kind: "read", needs: "users.view", run: () => isStaffAccount(targets.customer.id) },
        { name: "getUserFormOptions", kind: "read", needs: "users.create", run: () => getUserFormOptions() },
        {
          name: "UserSheet",
          kind: "read",
          needs: "users.view",
          run: () => UserSheet({ params: Promise.resolve({ userId: targets.customer.id }), searchParams: Promise.resolve({}) }),
        },
        { name: "UserList", kind: "read", needs: "users.view", run: () => UserList({ searchParams: Promise.resolve({ q: run }) }) },
        { name: "NewAccount", kind: "read", needs: "users.create", run: () => NewAccount({ searchParams: Promise.resolve({}) }) },
      ],
      () => targets.customer,
    );
  });
});
