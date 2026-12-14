import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  io: async () => undefined,
}));
vi.mock("next/headers", () => import("./support/request-context"));

import { randomBytes } from "node:crypto";
import { isValidElement, type ReactElement } from "react";

import { AuditFilterBar } from "@/components/admin/audit/audit-filter-bar";
import { AuditList } from "@/components/admin/audit/audit-list";
import { DataTable, type DataTableColumn } from "@/components/admin/kit";
import { routes } from "@/config/routes";
import { OWNER_ROLE_ID, roleNameKey } from "@/domain/access";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { AUDIT_DATE_ORDER_MESSAGE, AUDIT_LIST, type AuditListQuery } from "@/lib/validation/admin/audit";
import { readActorSnapshot, recordRefusal, roleTarget, toAccessEventRow, userTarget } from "@/server/admin/access/audit";
import { listAccessEvents, type AuditListResult } from "@/server/admin/access/audit-read";
import type { AccessEventDTO } from "@/types/access";

import { hasSeededDatabase } from "../setup/test-db";
import {
  asAccount,
  createStaff,
  destroyStaff,
  everythingBut,
  exactly,
  expectNotFoundDigest,
  type StaffFixture,
} from "./support/staff";

/**
 * The audit log: who may read it, its search and filters, its pages, and how each row reads, as the
 * service returns it and as the page lays it out. Audit rows can never be deleted, so every event this
 * file records carries the run's mark in a name and every query searches for its own mark: the seeded
 * events, and those of earlier runs on the same database, never show in the results.
 */

const RUN = randomBytes(3).toString("hex");
const MARK = `zq${RUN}`;
const EMAIL_DOMAIN = `itest-audit-${RUN}.example`;
const SIGN_IN_REDIRECT = { digest: expect.stringMatching(/^NEXT_REDIRECT;(push|replace);\/account\/sign-in/) };

/** Accounts and roles this file made, removed in afterAll (their events stay, as all events do). */
const madeUserIds: string[] = [];
const madeRoleIds: string[] = [];

type EventFields = Partial<Omit<Prisma.AccessEventCreateInput, "details">> & { details?: Prisma.InputJsonValue };

/** One event row as a writer would leave it; every field can be set, the date included. */
async function recordEvent(mark: string, fields: EventFields = {}): Promise<string> {
  const row = await db.accessEvent.create({
    data: {
      action: "user.enabled",
      outcome: "done",
      actorName: `Freja Holm-${mark}`,
      actorEmail: `freja-${mark}@${EMAIL_DOMAIN}`,
      actorRole: "Owner",
      targetType: "user",
      targetName: `Lan Tran-${mark}`,
      targetEmail: `lan-${mark}@${EMAIL_DOMAIN}`,
      ...fields,
      details: fields.details ?? {},
    },
    select: { id: true },
  });
  return row.id;
}

async function createAccount(firstName: string, lastName: string): Promise<{ id: string; firstName: string; lastName: string; email: string }> {
  const user = await db.user.create({
    data: {
      email: `${firstName.toLowerCase()}-${madeUserIds.length + 1}@${EMAIL_DOMAIN}`,
      passwordHash: "not-a-real-hash",
      firstName,
      lastName,
    },
    select: { id: true, firstName: true, lastName: true, email: true },
  });
  madeUserIds.push(user.id);
  return user;
}

async function createRole(name: string): Promise<{ id: string; name: string }> {
  const role = await db.staffRole.create({
    data: { name, nameKey: roleNameKey(name), description: "Made by the audit log test.", permissions: ["orders.view"] },
    select: { id: true, name: true },
  });
  madeRoleIds.push(role.id);
  return role;
}

/** The log's query for `raw`, searching for `mark` unless the raw values search for something else. */
function queryFor(mark: string, raw: Record<string, string> = {}): AuditListQuery {
  return AUDIT_LIST.parse({ q: mark, ...raw });
}

let owner: StaffFixture;
let customer: { id: string };

function listAs(account: { id: string }, query: AuditListQuery): Promise<AuditListResult> {
  return asAccount(account, () => listAccessEvents(query));
}

async function idsOf(mark: string, raw: Record<string, string> = {}): Promise<string[]> {
  return (await listAs(owner, queryFor(mark, raw))).items.map((event) => event.id);
}

type TreeElement = ReactElement<Record<string, unknown>>;

/** The elements the page component returned at its top level (it returns a fragment). */
function topElements(tree: unknown): TreeElement[] {
  if (!isValidElement<{ children?: unknown }>(tree)) return [];
  const children = tree.props.children;
  return (Array.isArray(children) ? children : [children]).filter((child): child is TreeElement => isValidElement(child));
}

function elementOf(tree: unknown, type: unknown): TreeElement {
  const found = topElements(tree).find((element) => element.type === type);
  if (!found) throw new Error("The page did not render the element the test looks for.");
  return found;
}

describe.skipIf(!hasSeededDatabase)("the admin's audit log", () => {
  beforeAll(async () => {
    owner = await createStaff(OWNER_ROLE_ID);
    customer = await createAccount("Customer", `Audit-${MARK}`);
  });

  afterAll(async () => {
    await destroyStaff();
    await db.staffMember.deleteMany({ where: { roleId: { in: madeRoleIds } } });
    await db.user.deleteMany({ where: { id: { in: madeUserIds } } });
    await db.staffRole.deleteMany({ where: { id: { in: madeRoleIds } } });
  });

  describe("who may read it", () => {
    const mark = `${MARK}guard`;
    /** The service and the page's data component, each guarded on its own. */
    const readers: ReadonlyArray<readonly [string, () => Promise<unknown>]> = [
      ["the service", () => listAccessEvents(queryFor(mark))],
      ["the page", () => AuditList({ searchParams: Promise.resolve({ q: mark }) })],
    ];

    beforeAll(async () => {
      await recordEvent(mark);
    });

    it.each(readers)("%s sends a visitor to sign in and answers 404 to a customer", async (_name, run) => {
      await expect(asAccount(null, run)).rejects.toMatchObject(SIGN_IN_REDIRECT);
      await expectNotFoundDigest(asAccount(customer, run));
    });

    it.each(readers)("%s answers 404 to staff with every key but audit.view, and opens for audit.view alone", async (_name, run) => {
      await expectNotFoundDigest(asAccount(await createStaff(everythingBut("audit.view")), run));
      await expect(asAccount(await createStaff(exactly("audit.view")), run)).resolves.toBeDefined();
    });

    it("tells the page which targets the reader's role may open", async () => {
      expect((await listAs(owner, queryFor(mark))).links).toEqual({ accounts: true, roles: true });
      const auditor = await createStaff(exactly("audit.view"));
      expect((await listAs(auditor, queryFor(mark))).links).toEqual({ accounts: false, roles: false });
      const result = await listAs(auditor, queryFor(mark));
      expect(result.total).toBe(1);
    });
  });

  describe("its filters", () => {
    const mark = `${MARK}filters`;
    let roleChanged: string;
    let refusedRoleChange: string;
    let roleEdited: string;
    let exported: string;
    let refusedRoleEdit: string;

    beforeAll(async () => {
      roleChanged = await recordEvent(mark, {
        createdAt: new Date("2021-03-01T10:00:00.000Z"),
        action: "user.role_changed",
        details: { from: null, to: { id: "role-support", name: "Support" }, sessionsEnded: 0, via: "admin" },
      });
      refusedRoleChange = await recordEvent(mark, {
        createdAt: new Date("2021-03-02T23:59:59.999Z"),
        action: "access.refused",
        outcome: "refused",
        details: { attempted: "user.role_changed", reason: "role_above_you", roleName: "Admin" },
      });
      roleEdited = await recordEvent(mark, {
        createdAt: new Date("2021-03-03T00:00:00.000Z"),
        action: "role.updated",
        targetType: "role",
        targetName: "Support",
        targetEmail: null,
        details: { descriptionChanged: false, added: ["orders.view"], removed: [], version: 2, members: 0 },
      });
      exported = await recordEvent(mark, {
        createdAt: new Date("2021-03-04T08:00:00.000Z"),
        action: "data.exported",
        targetType: "export",
        targetName: "Newsletter subscribers",
        targetEmail: null,
        details: { kind: "newsletter", rows: 3, filters: {} },
      });
      refusedRoleEdit = await recordEvent(mark, {
        createdAt: new Date("2021-03-05T12:00:00.000Z"),
        action: "access.refused",
        outcome: "refused",
        targetType: "role",
        targetName: "Admin",
        targetEmail: null,
        details: { attempted: "role.updated", reason: "owner_only" },
      });
    });

    it("lists every event, newest first, without one", async () => {
      expect(await idsOf(mark)).toEqual([refusedRoleEdit, exported, roleEdited, refusedRoleChange, roleChanged]);
    });

    it("keeps what was done or what was refused", async () => {
      const refused = await listAs(owner, queryFor(mark, { outcome: "refused" }));
      expect(refused.items.map((event) => event.id)).toEqual([refusedRoleEdit, refusedRoleChange]);
      expect(refused.items.map((event) => event.outcome)).toEqual(["refused", "refused"]);
      expect(refused.items[1]?.summary).toBe(`Refused: tried to assign Admin to Lan Tran-${mark} (above their access)`);
      expect(await idsOf(mark, { outcome: "done" })).toEqual([exported, roleEdited, roleChanged]);
    });

    it("keeps one kind of target", async () => {
      expect(await idsOf(mark, { target: "accounts" })).toEqual([refusedRoleChange, roleChanged]);
      expect(await idsOf(mark, { target: "roles" })).toEqual([refusedRoleEdit, roleEdited]);
      expect(await idsOf(mark, { target: "exports" })).toEqual([exported]);
    });

    it("finds an action done and the refused attempts at it, which the outcome then tells apart", async () => {
      expect(await idsOf(mark, { action: "user.role_changed" })).toEqual([refusedRoleChange, roleChanged]);
      expect(await idsOf(mark, { action: "user.role_changed", outcome: "refused" })).toEqual([refusedRoleChange]);
      expect(await idsOf(mark, { action: "role.updated", outcome: "done" })).toEqual([roleEdited]);
      expect(await idsOf(mark, { action: "data.exported" })).toEqual([exported]);
      expect(await idsOf(mark, { action: "user.created" })).toEqual([]);
    });

    it("keeps whole UTC days between the dates, either end open", async () => {
      expect(await idsOf(mark, { from: "2021-03-02", to: "2021-03-02" })).toEqual([refusedRoleChange]);
      expect(await idsOf(mark, { from: "2021-03-02", to: "2021-03-03" })).toEqual([roleEdited, refusedRoleChange]);
      expect(await idsOf(mark, { from: "2021-03-03" })).toEqual([refusedRoleEdit, exported, roleEdited]);
      expect(await idsOf(mark, { to: "2021-03-02" })).toEqual([refusedRoleChange, roleChanged]);
    });

    it("combines its filters", async () => {
      expect(await idsOf(mark, { target: "roles", outcome: "done", from: "2021-03-01", to: "2021-03-31" })).toEqual([roleEdited]);
    });

    it("finds nothing for dates the wrong way round, and the page says why and offers to swap them", async () => {
      const reversed = { q: mark, from: "2021-03-03", to: "2021-03-02" };
      expect((await listAs(owner, AUDIT_LIST.parse(reversed))).total).toBe(0);

      const tree = await asAccount(owner, () => AuditList({ searchParams: Promise.resolve(reversed) }));
      expect(elementOf(tree, AuditFilterBar).props.dateError).toBe(AUDIT_DATE_ORDER_MESSAGE);
      const empty = elementOf(tree, DataTable).props.empty as TreeElement;
      expect(empty.props.dateError).toBe(AUDIT_DATE_ORDER_MESSAGE);

      const fine = await asAccount(owner, () => AuditList({ searchParams: Promise.resolve({ q: mark, from: "2021-03-02" }) }));
      expect(elementOf(fine, AuditFilterBar).props.dateError).toBeNull();
    });
  });

  describe("its search", () => {
    const mark = `${MARK}search`;
    let byAstrid: string;
    let aboutAstrid: string;
    let export_: string;

    beforeAll(async () => {
      byAstrid = await recordEvent(mark, {
        createdAt: new Date("2022-05-01T09:00:00.000Z"),
        actorName: `Astrid Lund-${mark}`,
        actorEmail: `astrid-${mark}@${EMAIL_DOMAIN}`,
        targetName: `Mads Berg-${mark}`,
        targetEmail: `mads-${mark}@${EMAIL_DOMAIN}`,
      });
      aboutAstrid = await recordEvent(mark, {
        createdAt: new Date("2022-05-02T09:00:00.000Z"),
        targetName: `Astrid Lund-${mark}`,
        targetEmail: `astrid-${mark}@${EMAIL_DOMAIN}`,
      });
      export_ = await recordEvent(mark, {
        createdAt: new Date("2022-05-03T09:00:00.000Z"),
        action: "data.exported",
        targetType: "export",
        targetName: "Newsletter subscribers",
        targetEmail: null,
        details: { kind: "newsletter", rows: 0, filters: {} },
      });
    });

    it("finds a name as who acted or who it was about, in any letter case", async () => {
      expect(await idsOf(`ASTRID LUND-${mark.toUpperCase()}`)).toEqual([aboutAstrid, byAstrid]);
      expect(await idsOf(`Mads Berg-${mark}`)).toEqual([byAstrid]);
    });

    it("finds an email as who acted or who it was about", async () => {
      expect(await idsOf(`freja-${mark}@`)).toEqual([export_, aboutAstrid]);
      expect(await idsOf(`mads-${mark}@`)).toEqual([byAstrid]);
    });

    it("finds nothing for a name nobody had", async () => {
      expect((await listAs(owner, queryFor(`Nobody-${mark}`))).total).toBe(0);
    });
  });

  describe("its pages", () => {
    const mark = `${MARK}pages`;
    const COUNT = 52;
    const START = Date.parse("2020-01-01T00:00:00.000Z");
    const MINUTE = 60_000;
    let ids: string[];

    beforeAll(async () => {
      ids = [];
      // One at a time, so the ids follow the dates as a writer's would.
      for (let index = 0; index < COUNT; index += 1) {
        ids.push(await recordEvent(mark, { createdAt: new Date(START + index * MINUTE) }));
      }
    });

    it("shows 50 to a page, newest first, and the rest on the next", async () => {
      const first = await listAs(owner, queryFor(mark));
      expect(first).toMatchObject({ total: COUNT, page: 1, pageCount: 2, perPage: 50 });
      expect(first.items.map((event) => event.id)).toEqual(ids.slice(2).reverse());
      const second = await listAs(owner, queryFor(mark, { page: "2" }));
      expect(second.items.map((event) => event.id)).toEqual([ids[1], ids[0]]);
    });

    it("serves the last page for one past the end, and turns round on request", async () => {
      const past = await listAs(owner, queryFor(mark, { page: "9" }));
      expect(past.page).toBe(2);
      expect(past.items).toHaveLength(2);
      const oldest = await listAs(owner, queryFor(mark, { dir: "asc" }));
      expect(oldest.items[0]?.id).toBe(ids[0]);
    });
  });

  describe("each row", () => {
    // One mark per test, none a part of another, so no test's search finds another's events.
    const marks = { held: `${MARK}r1`, refusal: `${MARK}r2`, links: `${MARK}r3`, export: `${MARK}r4`, broken: `${MARK}r5` };

    it("shows who acted with the role they held then, after a rename and a role change", async () => {
      const mark = marks.held;
      const actor = await createStaff("role-support");
      const target = await createAccount("Lan", `Tran-${mark}`);
      const snapshot = await readActorSnapshot(actor.id);
      if (!snapshot) throw new Error("The actor's account is gone.");
      await db.accessEvent.create({
        data: toAccessEventRow(
          { action: "user.disabled", target: userTarget(target), details: { sessionsEnded: 1 } },
          snapshot,
          "203.0.113.9",
        ),
      });
      await db.staffMember.update({ where: { userId: actor.id }, data: { roleId: "role-manager" } });
      await db.user.update({ where: { id: actor.id }, data: { firstName: "Renamed" } });

      const [event] = (await listAs(owner, queryFor(`Tran-${mark}`))).items;
      expect(event?.actor).toEqual({ id: actor.id, name: snapshot.name, email: actor.email, roleName: "Support" });
      expect(event?.summary).toBe(`Disabled sign-in for Lan Tran-${mark}`);
      expect(event?.ipAddress).toBe("203.0.113.9");
      expect(event?.details).toEqual({ facts: [{ term: "Sessions ended", description: "1" }], added: [], removed: [] });
    });

    it("lists a refusal the writer recorded, as Refused, with what it tried", async () => {
      const mark = marks.refusal;
      const target = await createAccount("Mads", `Berg-${mark}`);
      await asAccount(owner, async () => {
        const snapshot = await readActorSnapshot(owner.id);
        if (!snapshot) throw new Error("The Owner's account is gone.");
        await recordRefusal(snapshot, {
          attempted: "user.role_changed",
          target: userTarget(target),
          reason: "role_above_you",
          roleName: "Admin",
        });
      });

      const { items } = await listAs(owner, queryFor(`Berg-${mark}`, { outcome: "refused" }));
      expect(items).toHaveLength(1);
      expect(items[0]).toMatchObject({
        action: "access.refused",
        outcome: "refused",
        summary: `Refused: tried to assign Admin to Mads Berg-${mark} (above their access)`,
        actor: { id: owner.id, roleName: "Owner" },
        details: { facts: [{ term: "Attempted", description: "Account role changed" }, { term: "Role", description: "Admin" }] },
      });
    });

    it("links a target only while it exists, and only for a role that may open it", async () => {
      const mark = marks.links;
      const kept = await createAccount("Kept", `Account-${mark}`);
      const gone = await createAccount("Gone", `Account-${mark}`);
      const keptRole = await createRole(`Kept role ${mark}`);
      const goneRole = await createRole(`Gone role ${mark}`);
      const actor = { userId: owner.id, name: `Freja Holm-${mark}`, email: owner.email, roleName: "Owner" };
      const write = (event: Parameters<typeof toAccessEventRow>[0]) =>
        db.accessEvent.create({ data: toAccessEventRow(event, actor, null), select: { id: true } });
      const keptEvent = await write({ action: "user.enabled", target: userTarget(kept), details: {} });
      const goneEvent = await write({ action: "user.enabled", target: userTarget(gone), details: {} });
      const keptRoleEvent = await write({ action: "role.deleted", target: roleTarget(keptRole), details: { permissions: [] } });
      const goneRoleEvent = await write({ action: "role.deleted", target: roleTarget(goneRole), details: { permissions: [] } });
      await db.user.delete({ where: { id: gone.id } });
      await db.staffRole.delete({ where: { id: goneRole.id } });

      const byId = (result: AuditListResult) => new Map(result.items.map((event) => [event.id, event]));
      const events = byId(await listAs(owner, queryFor(`Freja Holm-${mark}`)));
      expect(events.get(keptEvent.id)?.target).toMatchObject({ type: "user", id: kept.id, exists: true });
      expect(events.get(goneEvent.id)?.target).toMatchObject({ type: "user", id: gone.id, name: `Gone Account-${mark}`, exists: false });
      expect(events.get(keptRoleEvent.id)?.target).toMatchObject({ type: "role", exists: true });
      expect(events.get(goneRoleEvent.id)?.target).toMatchObject({ type: "role", name: `Gone role ${mark}`, exists: false });

      // The page's Target cell: a link for the Owner while the record exists, plain text otherwise.
      const hrefsFor = async (account: { id: string }) => {
        const tree = await asAccount(account, () =>
          AuditList({ searchParams: Promise.resolve({ q: `Freja Holm-${mark}` }) }),
        );
        const table = elementOf(tree, DataTable).props as { columns: DataTableColumn<AccessEventDTO>[]; rows: AccessEventDTO[] };
        const targetColumn = table.columns.find((column) => column.key === "target");
        if (!targetColumn) throw new Error("The table has no Target column.");
        return new Map(table.rows.map((row) => [row.id, (targetColumn.cell(row) as TreeElement).props.href]));
      };
      const ownerHrefs = await hrefsFor(owner);
      expect(ownerHrefs.get(keptEvent.id)).toBe(routes.adminUser(kept.id));
      expect(ownerHrefs.get(goneEvent.id)).toBeNull();
      expect(ownerHrefs.get(keptRoleEvent.id)).toBe(routes.adminRole(keptRole.id));
      expect(ownerHrefs.get(goneRoleEvent.id)).toBeNull();
      const auditorHrefs = await hrefsFor(await createStaff(exactly("audit.view")));
      expect([...auditorHrefs.values()]).toEqual([null, null, null, null]);
    });

    it("never links an export", async () => {
      const id = await recordEvent(marks.export, {
        action: "data.exported",
        targetType: "export",
        targetId: null,
        targetName: "Newsletter subscribers",
        targetEmail: null,
        details: { kind: "newsletter", rows: 1, filters: { status: "subscribed" } },
      });
      const [event] = (await listAs(owner, queryFor(marks.export))).items;
      expect(event?.id).toBe(id);
      expect(event?.target).toMatchObject({ type: "export", exists: false });
      expect(event?.summary).toBe("Exported 1 newsletter subscriber");
    });

    it("tolerates details that no longer parse and actions it does not know", async () => {
      const broken = marks.broken;
      const garbled = await recordEvent(broken, {
        createdAt: new Date("2023-01-03T00:00:00.000Z"),
        action: "user.role_changed",
        details: { nonsense: true },
      });
      const notAnObject = await recordEvent(broken, {
        createdAt: new Date("2023-01-02T00:00:00.000Z"),
        action: "role.updated",
        targetType: "role",
        details: [1, 2, 3],
      });
      const unknown = await recordEvent(broken, {
        createdAt: new Date("2023-01-01T00:00:00.000Z"),
        action: "user.teleported",
        targetType: "planet",
        details: {},
      });

      const { items } = await listAs(owner, queryFor(broken));
      expect(items.map((event) => event.id)).toEqual([garbled, notAnObject, unknown]);
      expect(items.map((event) => event.details)).toEqual([null, null, null]);
      expect(items.map((event) => event.summary)).toEqual([
        `Changed Lan Tran-${broken}'s role`,
        `Changed the Lan Tran-${broken} role`,
        "Recorded an access change",
      ]);
      expect(items[2]?.target).toMatchObject({ type: "export", exists: false });
    });
  });
});
