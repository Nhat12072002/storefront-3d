import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => import("./support/request-context"));

import { randomBytes } from "node:crypto";

import {
  CHANGE_PASSWORD_FIRST_MESSAGE,
  DENY_MESSAGES,
  OWNER_ROLE_ID,
  closePermissions,
  type AccessEventDetails,
} from "@/domain/access";
import { Prisma } from "@/generated/prisma/client";
import { generatePassword, hashPassword } from "@/lib/auth/password";
import { db } from "@/lib/db";
import { checkRateLimits } from "@/server/account/rate-limits";
import { recordRefusal, userTarget } from "@/server/admin/access/audit";
import { END_ALL_ACCESS, cleanUpAccess } from "@/server/admin/access/cleanup";
import { syncLegacyRole } from "@/server/admin/access/legacy-role";
import {
  ACCESS_EMAIL_TAKEN_MESSAGE,
  ACCESS_RETRY_MESSAGE,
  ACCESS_TARGET_GONE_MESSAGE,
  NOT_ALLOWED_MESSAGE,
  ROLE_NAME_TAKEN_MESSAGE,
  lockAccessWrites,
  refuseChange,
  withAccessChange,
} from "@/server/admin/access/lock";
import { STEP_UP_REQUIRED_MESSAGE, verifyActorPassword } from "@/server/admin/access/reauth";
import { fail, ok } from "@/types/action";

import { hasSeededDatabase } from "../setup/test-db";
import { CookieJar, runInRequest } from "./support/request-context";

/**
 * The access-write core: the serialized transaction, its audit row, refusals, database refusals as
 * answers, step-up. Every account and the role are made for this run (the email domain carries the run
 * id). Audit rows can never be deleted, so each assertion reads only rows about this run's accounts.
 */

const CLIENT_IP = "198.18.7.7";
/** Well-formed, but no row has it. */
const UNKNOWN_ID = "caccesslockunknown00000000";

describe.skipIf(!hasSeededDatabase)("access writes", () => {
  const run = randomBytes(3).toString("hex");
  const domain = `itest-lock-${run}.example`;
  const roleName = `Lock test ${run}`;
  const password = `lock-test-${run}-password`;
  let roleId = "";
  let actorId = "";
  let actorPasswordHash = "";
  let counter = 0;

  const inRequest = <T>(work: () => Promise<T>) => runInRequest(new CookieJar(), work, { ip: CLIENT_IP });

  async function createAccount(label: string, extra: { roleId?: string; disabled?: boolean; passwordDue?: boolean } = {}) {
    counter += 1;
    const user = await db.user.create({
      data: {
        email: `${label}-${counter}@${domain}`,
        passwordHash: actorPasswordHash,
        firstName: "Lock",
        lastName: `${label}-${run}`,
        disabledAt: extra.disabled ? new Date() : null,
        passwordChangeRequired: extra.passwordDue ?? false,
        staffMembership: extra.roleId ? { create: { roleId: extra.roleId } } : undefined,
      },
      select: { id: true, firstName: true, lastName: true, email: true },
    });
    return user;
  }

  const eventsAbout = (targetId: string) =>
    db.accessEvent.findMany({ where: { targetId }, orderBy: { createdAt: "asc" } });

  beforeAll(async () => {
    actorPasswordHash = await hashPassword(password);
    const role = await db.staffRole.create({
      data: {
        name: roleName,
        nameKey: roleName.toLowerCase(),
        permissions: closePermissions(["users.disable", "users.reset_password", "users.assign_role"]),
      },
    });
    roleId = role.id;
    actorId = (await createAccount("actor", { roleId })).id;
  });

  afterAll(async () => {
    await db.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
    await db.staffRole.deleteMany({ where: { id: roleId } });
  });

  it("commits a done change with exactly one audit row of snapshots, and nothing secret", async () => {
    const target = await createAccount("reset");
    const generated = generatePassword();
    const generatedHash = await hashPassword(generated);
    // A careless caller spreads the password into the details: the row must still not hold it.
    const details = { mode: "generate", via: "admin", password: generated, passwordHash: generatedHash };

    const result = await inRequest(() =>
      withAccessChange(actorId, async (tx) => {
        await tx.user.update({ where: { id: target.id }, data: { passwordHash: generatedHash, passwordChangeRequired: true } });
        return ok({
          value: target.id,
          event: { action: "user.password_reset", target: userTarget(target), details: details as AccessEventDetails<"user.password_reset"> },
        });
      }),
    );

    expect(result).toEqual(ok(target.id));
    expect(await db.user.findUnique({ where: { id: target.id }, select: { passwordChangeRequired: true } })).toEqual({
      passwordChangeRequired: true,
    });
    const events = await eventsAbout(target.id);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      action: "user.password_reset",
      outcome: "done",
      actorId,
      actorName: `Lock actor-${run}`,
      actorEmail: expect.stringMatching(`@${domain}$`),
      actorRole: roleName,
      targetType: "user",
      targetName: `Lock reset-${run}`,
      targetEmail: target.email,
      ipAddress: CLIENT_IP,
      details: { mode: "generate", via: "admin" },
    });
    const stored = JSON.stringify(events[0]);
    expect(stored).not.toContain(generated);
    expect(stored).not.toContain(generatedHash);
  });

  it("rolls back a refused change and records only the attempt", async () => {
    const target = await createAccount("refused");
    const result = await inRequest(() =>
      withAccessChange(actorId, async (tx) => {
        await tx.user.update({ where: { id: target.id }, data: { firstName: "Changed", disabledAt: new Date() } });
        return refuseChange({ reason: "outranked", attempted: "user.disabled", target: userTarget(target) });
      }),
    );

    expect(result).toEqual(fail("FORBIDDEN", DENY_MESSAGES.outranked));
    expect(await db.user.findUnique({ where: { id: target.id }, select: { firstName: true, disabledAt: true } })).toEqual({
      firstName: "Lock",
      disabledAt: null,
    });
    const events = await eventsAbout(target.id);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      action: "access.refused",
      outcome: "refused",
      actorId,
      actorRole: roleName,
      ipAddress: CLIENT_IP,
      details: { attempted: "user.disabled", reason: "outranked" },
    });
  });

  it("rolls back a plain failure and records nothing", async () => {
    const target = await createAccount("plain");
    const result = await inRequest(() =>
      withAccessChange(actorId, async (tx) => {
        await tx.user.update({ where: { id: target.id }, data: { disabledAt: new Date() } });
        return fail("CONFLICT", "Already disabled.");
      }),
    );

    expect(result).toEqual(fail("CONFLICT", "Already disabled."));
    expect(await db.user.findUnique({ where: { id: target.id }, select: { disabledAt: true } })).toEqual({ disabledAt: null });
    expect(await eventsAbout(target.id)).toEqual([]);
  });

  it("gives words to a state-based refusal", async () => {
    const target = await createAccount("stale");
    const result = await inRequest(() =>
      withAccessChange(actorId, async () => refuseChange({ reason: "stale", attempted: "user.role_changed", target: userTarget(target) })),
    );
    expect(result).toEqual(fail("CONFLICT", DENY_MESSAGES.stale));
  });

  it("refuses an actor who is no longer an enabled staff member with a password of their own", async () => {
    const target = await createAccount("untouched");
    const customer = await createAccount("customer");
    const disabled = await createAccount("disabled", { roleId, disabled: true });
    const passwordDue = await createAccount("due", { roleId, passwordDue: true });
    const apply = vi.fn(async () => ok({ value: null, event: { action: "user.enabled" as const, target: userTarget(target), details: {} } }));

    for (const id of [customer.id, disabled.id, UNKNOWN_ID]) {
      expect(await inRequest(() => withAccessChange(id, apply))).toEqual(fail("FORBIDDEN", NOT_ALLOWED_MESSAGE));
    }
    expect(await inRequest(() => withAccessChange(passwordDue.id, apply))).toEqual(fail("FORBIDDEN", CHANGE_PASSWORD_FIRST_MESSAGE));
    expect(apply).not.toHaveBeenCalled();
    expect(await eventsAbout(target.id)).toEqual([]);
  });

  it("answers database refusals instead of throwing, and records nothing", async () => {
    const target = await createAccount("taken");
    const write = (work: Parameters<typeof withAccessChange<null>>[1]) => inRequest(() => withAccessChange(actorId, work));
    const never = () => refuseChange({ reason: "self", attempted: "user.created", target: userTarget(target) });

    const takenEmail = await write(async (tx) => {
      await tx.user.create({ data: { email: target.email, passwordHash: "x", firstName: "Dup", lastName: "Dup" } });
      return never();
    });
    expect(takenEmail).toEqual(fail("CONFLICT", ACCESS_EMAIL_TAKEN_MESSAGE, { email: [ACCESS_EMAIL_TAKEN_MESSAGE] }));

    const takenName = await write(async (tx) => {
      await tx.staffRole.create({ data: { name: roleName, nameKey: roleName.toLowerCase(), permissions: [] } });
      return never();
    });
    expect(takenName).toEqual(fail("CONFLICT", ROLE_NAME_TAKEN_MESSAGE, { name: [ROLE_NAME_TAKEN_MESSAGE] }));

    const missingRole = await write(async (tx) => {
      await tx.staffMember.create({ data: { userId: target.id, roleId: UNKNOWN_ID } });
      return never();
    });
    expect(missingRole).toEqual(fail("CONFLICT", DENY_MESSAGES.role_in_use));

    const missingRow = await write(async (tx) => {
      await tx.user.update({ where: { id: UNKNOWN_ID }, data: { firstName: "Nobody" } });
      return never();
    });
    expect(missingRow).toEqual(fail("NOT_FOUND", ACCESS_TARGET_GONE_MESSAGE));

    // PostgreSQL ending the transaction as a deadlock or a serialization failure, as the client raises it.
    const deadlocked = await write(async (tx) => {
      await tx.user.update({ where: { id: target.id }, data: { firstName: "Deadlocked" } });
      throw new Prisma.PrismaClientKnownRequestError("Transaction failed due to a write conflict or a deadlock.", {
        code: "P2034",
        clientVersion: "test",
      });
    });
    expect(deadlocked).toEqual(fail("CONFLICT", ACCESS_RETRY_MESSAGE));
    expect((await db.user.findUniqueOrThrow({ where: { id: target.id }, select: { firstName: true } })).firstName).toBe("Lock");

    await expect(write(async () => Promise.reject(new Error("unexpected")))).rejects.toThrow("unexpected");
    expect(await eventsAbout(target.id)).toEqual([]);
  });

  it("fails closed when the Owner role is missing", async () => {
    class RollBack extends Error {}
    const owners = await db.staffMember.count({ where: { roleId: OWNER_ROLE_ID } });
    await expect(
      db.$transaction(async (tx) => {
        await tx.staffMember.deleteMany({ where: { roleId: OWNER_ROLE_ID } });
        await tx.staffRole.delete({ where: { id: OWNER_ROLE_ID } });
        await expect(lockAccessWrites(tx)).rejects.toThrow("The Owner role is missing");
        throw new RollBack();
      }),
    ).rejects.toBeInstanceOf(RollBack);
    expect(await db.staffMember.count({ where: { roleId: OWNER_ROLE_ID } })).toBe(owners);
    await db.$transaction((tx) => lockAccessWrites(tx));
  });

  it("records a refusal on its own, reading the actor when only the id is known", async () => {
    const target = await createAccount("attempt");
    await inRequest(() =>
      recordRefusal(actorId, { reason: "role_above_you", attempted: "user.role_changed", target: userTarget(target), roleName: "Admin" }),
    );
    const events = await eventsAbout(target.id);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      action: "access.refused",
      outcome: "refused",
      actorId,
      actorRole: roleName,
      targetEmail: target.email,
      ipAddress: CLIENT_IP,
      details: { attempted: "user.role_changed", reason: "role_above_you", roleName: "Admin" },
    });
  });

  it("checks the step-up password, records wrong ones, and stops after ten checks", { timeout: 60_000 }, async () => {
    const stepUpActor = await createAccount("step-up", { roleId });
    const target = await createAccount("step-up-target");
    const attempt = { attempted: "user.password_reset" as const, target: userTarget(target) };
    const check = (value: string) => inRequest(() => verifyActorPassword(stepUpActor.id, value, attempt));
    const wrong = fail("VALIDATION", DENY_MESSAGES.wrong_password, { currentPassword: ["That is not your password."] });

    expect(await check("")).toEqual(fail("VALIDATION", STEP_UP_REQUIRED_MESSAGE, { currentPassword: [STEP_UP_REQUIRED_MESSAGE] }));
    // The empty answer was not counted: one right and nine wrong use up the ten checks.
    expect(await check(password)).toEqual(ok());
    for (let attemptNumber = 2; attemptNumber <= 10; attemptNumber += 1) expect(await check("not-the-password")).toEqual(wrong);
    expect(await check(password)).toMatchObject({ ok: false, error: { code: "RATE_LIMITED" } });

    const events = await eventsAbout(target.id);
    expect(events).toHaveLength(9);
    for (const event of events) {
      expect(event).toMatchObject({ action: "access.refused", actorId: stepUpActor.id, details: { attempted: "user.password_reset", reason: "wrong_password" } });
    }
  });

  it("limits access writes per actor with their own words", async () => {
    const subject = `itest-lock-writes-${run}`;
    const count = () => inRequest(() => checkRateLimits([{ limit: "accessWritesPerActor", subject }]));
    for (let write = 1; write <= 30; write += 1) expect(await count()).toBeNull();
    expect(await count()).toEqual(fail("RATE_LIMITED", "Too many access changes. Wait a few minutes."));
  });

  it("removes what keeps an account in, and keeps the legacy flag in step", async () => {
    const target = await createAccount("cleanup");
    const expiresAt = new Date(Date.now() + 60_000);
    await db.session.create({ data: { tokenHash: `lock-${run}-session`, userId: target.id, expiresAt } });
    await db.passwordResetToken.create({ data: { tokenHash: `lock-${run}-reset`, userId: target.id, expiresAt } });
    await db.appearanceDraft.create({ data: { userId: target.id, value: {} } });

    const counts = await db.$transaction((tx) => cleanUpAccess(tx, target.id, END_ALL_ACCESS));
    expect(counts).toEqual({ sessionsEnded: 1, resetTokensDeleted: 1, draftsDeleted: 1 });
    expect(await db.$transaction((tx) => cleanUpAccess(tx, target.id, { sessions: true }))).toEqual({
      sessionsEnded: 0,
      resetTokensDeleted: 0,
      draftsDeleted: 0,
    });

    class RollBack extends Error {}
    const legacyRole = () => db.user.findUniqueOrThrow({ where: { id: target.id }, select: { role: true } });
    await expect(
      db.$transaction(async (tx) => {
        const read = () => tx.user.findUniqueOrThrow({ where: { id: target.id }, select: { role: true } });
        await tx.staffMember.create({ data: { userId: target.id, roleId: OWNER_ROLE_ID } });
        await syncLegacyRole(tx, target.id);
        expect(await read()).toEqual({ role: "ADMIN" });
        await tx.user.update({ where: { id: target.id }, data: { disabledAt: new Date() } });
        await syncLegacyRole(tx, target.id);
        expect(await read()).toEqual({ role: "CUSTOMER" });
        throw new RollBack();
      }),
    ).rejects.toBeInstanceOf(RollBack);
    expect(await legacyRole()).toEqual({ role: "CUSTOMER" });
  });
});
