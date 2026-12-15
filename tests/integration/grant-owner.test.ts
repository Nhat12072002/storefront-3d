import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { OWNER_ROLE_ID } from "@/domain/access/presets";
import type { PrismaClient } from "@/generated/prisma/client";
import { verifyPassword } from "@/lib/auth/password";
import { databaseProvider } from "@/lib/db";

import { COMMAND_LINE_ACTOR_NAME } from "../../prisma/seed-data/support/audit";
import { lockedPasswordHash } from "../../prisma/seed-data/support/passwords";
import { runGrantOwner, type GrantOwnerIo } from "../../scripts/db/grant-owner";
import { migrationNames } from "../support/migrations";

import { createScratchSqlite, type ScratchSqlite } from "./support/scratch-sqlite";

/**
 * `npm run db:grant-owner` on a database every migration built: a scratch SQLite file, handed to the
 * script in place of the URL it would open. The hidden prompt needs a terminal, so the tests answer it
 * through the script's io instead; the refusal without a terminal is covered in
 * tests/unit/staff-scripts.test.ts.
 */
describe.runIf(databaseProvider === "sqlite")("npm run db:grant-owner", () => {
  const SCRIPT_TIMEOUT_MS = 60_000;
  const PASSWORD = "a fresh owner passphrase";
  const HOUR_MS = 3_600_000;
  let scratch: ScratchSqlite;
  let prisma: PrismaClient;

  /** The script's io with `answers` typed at the prompt, one per question. */
  function scriptIo(answers: string[] = [], log: string[] = []): GrantOwnerIo & { questions: string[] } {
    const questions: string[] = [];
    return {
      env: { DATABASE_URL: "file:./prisma/never-opened.db", NODE_ENV: "test" as const },
      log: (line) => log.push(line),
      connect: () => scratch.prisma(),
      canPrompt: true,
      questions,
      readPassword: async (question) => {
        questions.push(question);
        const answer = answers.shift();
        if (answer === undefined) throw new Error("Asked more questions than the test answers.");
        return answer;
      },
    };
  }

  async function createAccount(email: string, firstName: string, data: { roleId?: string; disabled?: boolean } = {}) {
    return prisma.user.create({
      data: {
        email,
        firstName,
        lastName: "Test",
        passwordHash: lockedPasswordHash(email),
        role: data.roleId === OWNER_ROLE_ID ? "ADMIN" : "CUSTOMER",
        disabledAt: data.disabled ? new Date() : null,
        staffMembership: data.roleId ? { create: { roleId: data.roleId } } : undefined,
      },
      select: { id: true, passwordHash: true },
    });
  }

  async function addSessionAndResetLink(userId: string): Promise<void> {
    const expiresAt = new Date(Date.now() + HOUR_MS);
    await prisma.session.create({ data: { userId, tokenHash: randomUUID(), expiresAt } });
    await prisma.passwordResetToken.create({ data: { userId, tokenHash: randomUUID(), expiresAt } });
  }

  async function eventsFor(userId: string) {
    return prisma.accessEvent.findMany({ where: { targetId: userId }, orderBy: { action: "asc" } });
  }

  beforeAll(async () => {
    scratch = createScratchSqlite("grant-owner");
    await scratch.migrate(migrationNames("sqlite"));
    prisma = scratch.prisma();
  });

  afterAll(async () => {
    await scratch?.close();
  });

  it("makes a customer an Owner and records it as break-glass, ending no session", async () => {
    const kai = await createAccount("kai@shop.example", "Kai");
    await addSessionAndResetLink(kai.id);
    const log: string[] = [];

    const report = await runGrantOwner(["--email", " Kai@Shop.example "], scriptIo([], log));

    expect(report).toMatchObject({ email: "kai@shop.example", previousRole: null, roleChanged: true, enabled: false, passwordReset: false });
    const account = await prisma.user.findUniqueOrThrow({
      where: { id: kai.id },
      select: { role: true, passwordHash: true, staffMembership: { select: { roleId: true } }, _count: { select: { sessions: true } } },
    });
    expect(account).toMatchObject({ role: "ADMIN", passwordHash: kai.passwordHash, staffMembership: { roleId: OWNER_ROLE_ID } });
    expect(account._count.sessions).toBe(1);
    const [event] = await eventsFor(kai.id);
    expect(event).toMatchObject({
      action: "user.role_changed",
      outcome: "done",
      actorId: null,
      actorName: COMMAND_LINE_ACTOR_NAME,
      targetName: "Kai Test",
      targetEmail: "kai@shop.example",
      details: { from: null, to: { id: OWNER_ROLE_ID, name: "Owner" }, sessionsEnded: 0, via: "break-glass" },
    });
    expect(log).toEqual(["Break-glass on a local SQLite database:", "  kai@shop.example is now an Owner (was a customer)."]);
  });

  it("enables a disabled staff member as an Owner", async () => {
    const lan = await createAccount("lan@shop.example", "Lan", { roleId: "role-support", disabled: true });

    const report = await runGrantOwner(["--email=lan@shop.example"], scriptIo());

    expect(report).toMatchObject({ previousRole: "Support", roleChanged: true, enabled: true });
    expect(
      await prisma.user.findUniqueOrThrow({ where: { id: lan.id }, select: { role: true, disabledAt: true, staffMembership: { select: { roleId: true } } } }),
    ).toEqual({ role: "ADMIN", disabledAt: null, staffMembership: { roleId: OWNER_ROLE_ID } });
    const events = await eventsFor(lan.id);
    expect(events.map((event) => [event.action, event.details])).toEqual([
      ["user.enabled", {}],
      ["user.role_changed", { from: { id: "role-support", name: "Support" }, to: { id: OWNER_ROLE_ID, name: "Owner" }, sessionsEnded: 0, via: "break-glass" }],
    ]);
  });

  it("resets the password from the prompt, ending sessions and reset links", { timeout: SCRIPT_TIMEOUT_MS }, async () => {
    const kai = await prisma.user.findUniqueOrThrow({ where: { email: "kai@shop.example" }, select: { id: true } });
    await prisma.user.update({ where: { id: kai.id }, data: { passwordChangeRequired: true } });
    await addSessionAndResetLink(kai.id);
    const log: string[] = [];
    const io = scriptIo([PASSWORD, PASSWORD], log);

    const report = await runGrantOwner(["--email", "kai@shop.example", "--reset-password"], io);

    expect(io.questions).toHaveLength(2);
    expect(report).toMatchObject({ roleChanged: false, passwordReset: true, sessionsEnded: 2, resetLinksWithdrawn: 2 });
    const account = await prisma.user.findUniqueOrThrow({
      where: { id: kai.id },
      select: { passwordHash: true, passwordChangeRequired: true, _count: { select: { sessions: true, passwordResetTokens: true } } },
    });
    expect(await verifyPassword(PASSWORD, account.passwordHash)).toBe(true);
    expect(account).toMatchObject({ passwordChangeRequired: false, _count: { sessions: 0, passwordResetTokens: 0 } });
    const events = await eventsFor(kai.id);
    expect(events.map((event) => [event.action, event.details])).toEqual([
      ["user.password_reset", { mode: "type", via: "break-glass" }],
      ["user.role_changed", expect.objectContaining({ via: "break-glass" })],
    ]);
    expect(log).toEqual([
      "Break-glass on a local SQLite database:",
      "  kai@shop.example already holds the Owner role.",
      "  The new password is set: 2 sessions ended, 2 reset links withdrawn.",
    ]);
    const anywhere = JSON.stringify({ log, events: await prisma.accessEvent.findMany() });
    expect(anywhere).not.toContain(PASSWORD);
  });

  it("changes nothing when the two answers differ or the password is too short", async () => {
    const kai = await prisma.user.findUniqueOrThrow({ where: { email: "kai@shop.example" }, select: { id: true, passwordHash: true } });
    const events = await prisma.accessEvent.count();

    await expect(runGrantOwner(["--email", "kai@shop.example", "--reset-password"], scriptIo([PASSWORD, `${PASSWORD}!`]))).rejects.toThrow(
      "The two passwords differ. Nothing was changed.",
    );
    await expect(runGrantOwner(["--email", "kai@shop.example", "--reset-password"], scriptIo(["short", "short"]))).rejects.toThrow(
      /^Use 10 to 128 characters\. Nothing was changed\.$/,
    );

    expect(await prisma.user.findUniqueOrThrow({ where: { id: kai.id }, select: { passwordHash: true } })).toEqual({ passwordHash: kai.passwordHash });
    expect(await prisma.accessEvent.count()).toBe(events);
  });

  it("writes nothing for an active Owner, and refuses an address no account uses before asking", async () => {
    const events = await prisma.accessEvent.count();
    const log: string[] = [];
    await runGrantOwner(["--email", "lan@shop.example"], scriptIo([], log));
    expect(log).toContain("  lan@shop.example already holds the Owner role.");
    expect(await prisma.accessEvent.count()).toBe(events);

    const io = scriptIo([PASSWORD, PASSWORD]);
    await expect(runGrantOwner(["--email", "nobody@shop.example", "--reset-password"], io)).rejects.toThrow(
      "No account uses nobody@shop.example.",
    );
    expect(io.questions).toEqual([]);
  });

  it("refuses the public demo passwords with --remote", async () => {
    const io = scriptIo(["sotto-admin-demo", "sotto-admin-demo"]);
    const remote = { ...io, env: { DATABASE_URL: "postgresql://sotto@db.example.com:5432/sotto", NODE_ENV: "test" as const } };
    await expect(runGrantOwner(["--email", "kai@shop.example", "--reset-password", "--remote"], remote)).rejects.toThrow(
      "That is a public demo password, which --remote refuses. Nothing was changed.",
    );
  });
});
