import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  io: async () => undefined,
}));
vi.mock("next/headers", () => import("./support/request-context"));

import { randomBytes } from "node:crypto";

import { OWNER_ROLE_ID, closePermissions, roleNameKey, type Permission } from "@/domain/access";
import { hashPassword } from "@/lib/auth/password";
import { db } from "@/lib/db";
import { roleSheetSchema } from "@/lib/validation/admin/roles";
import { deleteStaffRole, updateStaffRole } from "@/server/admin/access/roles-write";
import { changeUserRole } from "@/server/admin/access/users-write";
import type { ActionResult } from "@/types/action";

import { hasSeededDatabase } from "../setup/test-db";
import { asAccount, createStaff, destroyStaff, type StaffFixture } from "./support/staff";

/**
 * Access changes that race (spec 6.3, 7.2), through the real services as two staff members acting at
 * the same moment: two Owners demoting each other, two saves of the same role version, and a role
 * deleted while someone gives it to an account. The access-write lock serializes them, and each one
 * re-reads what it decides on inside the lock, so the second sees the first's result. Each race runs
 * a few rounds on fresh accounts and roles, so more than one interleaving is tried.
 *
 * SQLite may answer a write that waited too long with a busy error instead of queueing it: that
 * counts as the race's loser, never as a second winner. Audit rows outlive the accounts; nothing here
 * reads them.
 */

const ROUNDS = 3;
/** How long the delete waits before it starts, round by round, in the delete-against-assignment race. */
const DELETE_LAGS_MS = [0, 5, 15, 40, 120] as const;
const ADMIN_ROLE_ID = "role-admin";
/** What SQLite says when a writer gave up waiting for the lock. */
const BUSY = /busy|locked|P2028|transaction/i;
/** Busy, or signed out to the sign-in page: a demoted Owner's sessions end with the demotion. */
const BUSY_OR_SIGNED_OUT = /busy|locked|P2028|transaction|NEXT_REDIRECT/i;

type Outcome = "won" | "lost";

/** A race's answer: a success, a refusal with one of `losingCodes`, or a throw `thrown` expects. */
function outcomeOf(
  settled: PromiseSettledResult<ActionResult<unknown>>,
  losingCodes: readonly string[],
  thrown: RegExp = BUSY,
): Outcome {
  if (settled.status === "rejected") {
    expect(String(settled.reason)).toMatch(thrown);
    return "lost";
  }
  if (settled.value.ok) return "won";
  expect(losingCodes, settled.value.error.message).toContain(settled.value.error.code);
  return "lost";
}

const winsOf = (outcomes: readonly Outcome[]) => outcomes.filter((outcome) => outcome === "won").length;

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

describe.skipIf(!hasSeededDatabase)("access changes at the same moment", () => {
  const run = randomBytes(3).toString("hex");
  const domain = `itest-concurrency-${run}.example`;
  const named = (label: string) => `Concurrency ${run} ${label}`;
  /** Every Owner acting here has this password, for the step-up questions. */
  const PASSWORD = `concurrency-${run}-password`;
  let passwordHash = "";
  let customerCount = 0;

  /** An Owner with PASSWORD as their own. */
  async function createOwner(): Promise<StaffFixture> {
    const owner = await createStaff(OWNER_ROLE_ID);
    await db.user.update({ where: { id: owner.id }, data: { passwordHash } });
    return owner;
  }

  async function createCustomer(): Promise<{ id: string }> {
    customerCount += 1;
    return db.user.create({
      data: {
        email: `customer-${customerCount}@${domain}`,
        passwordHash: "not-a-real-hash",
        firstName: "Race",
        lastName: `customer-${customerCount}-${run}`,
      },
      select: { id: true },
    });
  }

  /** A role straight in the database, at version 1, named after the run. */
  async function createRole(label: string, keys: readonly Permission[]): Promise<string> {
    const name = named(label);
    const role = await db.staffRole.create({
      data: { name, nameKey: roleNameKey(name), description: "", permissions: closePermissions(keys) },
      select: { id: true },
    });
    return role.id;
  }

  const roleInput = (name: string, description: string, permissions: readonly Permission[]) =>
    roleSheetSchema.parse({
      name,
      description,
      permissions: [...permissions],
      version: "1",
      fromRoleId: "",
      returnTo: "",
      currentPassword: "",
    });

  const activeOwners = () => db.staffMember.count({ where: { roleId: OWNER_ROLE_ID, user: { disabledAt: null } } });

  beforeAll(async () => {
    passwordHash = await hashPassword(PASSWORD);
  });

  afterAll(async () => {
    await db.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
    await destroyStaff();
    await db.staffRole.deleteMany({ where: { name: { startsWith: named("") } } });
  });

  it("lets at most one of two Owners demote the other, and an Owner always remains", async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      const [first, second] = [await createOwner(), await createOwner()];
      const demote = (actor: StaffFixture, target: StaffFixture) =>
        asAccount(actor, () =>
          changeUserRole({ userId: target.id, roleId: ADMIN_ROLE_ID, expectedRoleId: OWNER_ROLE_ID, currentPassword: PASSWORD }),
        );

      const settled = await Promise.allSettled([demote(first, second), demote(second, first)]);
      // The loser is no Owner by the time the lock is theirs: refused (only an Owner changes an Owner).
      const wins = winsOf(settled.map((result) => outcomeOf(result, ["FORBIDDEN", "CONFLICT"], BUSY_OR_SIGNED_OUT)));
      expect(wins).toBeLessThanOrEqual(1);

      const ownersLeft = await db.staffMember.count({ where: { userId: { in: [first.id, second.id] }, roleId: OWNER_ROLE_ID } });
      expect(ownersLeft).toBe(2 - wins);
      expect(ownersLeft).toBeGreaterThanOrEqual(1);
      expect(await activeOwners()).toBeGreaterThanOrEqual(1);
    }
  });

  it("lets one of two saves of the same role version through, and refuses the other as stale", async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      const [first, second] = [await createOwner(), await createOwner()];
      const name = named(`edited ${round}`);
      const roleId = await createRole(`edited ${round}`, ["orders.view"]);
      const save = (actor: StaffFixture, description: string) =>
        asAccount(actor, () => updateStaffRole(roleId, roleInput(name, description, ["orders.view"])));

      const settled = await Promise.allSettled([save(first, "Saved by the first Owner."), save(second, "Saved by the second Owner.")]);
      const outcomes = settled.map((result) => outcomeOf(result, ["CONFLICT"]));
      const busy = settled.filter((result) => result.status === "rejected").length;
      expect(winsOf(outcomes)).toBe(1);
      // Exactly one CONFLICT, unless SQLite answered the loser busy instead.
      const conflicts = settled.filter((result) => result.status === "fulfilled" && !result.value.ok);
      expect(conflicts.length + busy).toBe(1);

      const winner = outcomes.indexOf("won");
      const stored = await db.staffRole.findUniqueOrThrow({ where: { id: roleId }, select: { description: true, version: true } });
      expect(stored).toEqual({
        description: winner === 0 ? "Saved by the first Owner." : "Saved by the second Owner.",
        version: 2,
      });
    }
  });

  /**
   * The delete goes straight to the lock; the assignment reads the account and the role first, and a
   * customer made staff asks for the actor's password too. So the delete starts after a lag that grows
   * each round: the assignment gets there first in some rounds and second in others. Each round tries
   * a customer made staff and a member moved down to the role (no password asked).
   */
  it("leaves no membership of a deleted role when a delete and an assignment race", async () => {
    for (const lag of DELETE_LAGS_MS) {
      for (const isMove of [false, true]) {
        const [deleter, assigner] = [await createOwner(), await createOwner()];
        const roleId = await createRole(`raced ${lag} ${isMove ? "move" : "new"}`, ["orders.view"]);
        const member = isMove ? await createStaff(["orders.view", "orders.fulfil", "customers.view"]) : null;
        const account = member ?? (await createCustomer());
        const heldRoleId = member?.roleId ?? null;

        const removal = delay(lag).then(() => asAccount(deleter, () => deleteStaffRole({ roleId, version: 1 })));
        const assignment = asAccount(assigner, () =>
          changeUserRole({ userId: account.id, roleId, expectedRoleId: heldRoleId, currentPassword: isMove ? "" : PASSWORD }),
        );
        const settled = await Promise.allSettled([removal, assignment]);
        // The delete loses to a member (CONFLICT, role in use); the assignment to a deleted role (NOT_FOUND).
        const [deleted = "lost", assigned = "lost"] = settled.map((result) => outcomeOf(result, ["CONFLICT", "NOT_FOUND"]));
        const busy = settled.some((result) => result.status === "rejected");
        if (!busy) expect(winsOf([deleted, assigned])).toBe(1);

        const role = await db.staffRole.findUnique({ where: { id: roleId }, select: { id: true } });
        const membership = await db.staffMember.findUnique({ where: { userId: account.id }, select: { roleId: true } });
        expect(role === null).toBe(deleted === "won");
        expect(membership).toEqual(assigned === "won" ? { roleId } : heldRoleId ? { roleId: heldRoleId } : null);
        // No orphan: a membership never points at a role that is gone.
        if (!role) expect(await db.staffMember.count({ where: { roleId } })).toBe(0);
      }
    }
  });
});
