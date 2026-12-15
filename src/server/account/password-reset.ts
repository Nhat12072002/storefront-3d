import "server-only";

import { io } from "next/cache";
import { after } from "next/server";

import { routes } from "@/config/routes";
import { STORE } from "@/config/store";
import { hashPassword } from "@/lib/auth";
import { destroyAllSessions } from "@/lib/auth/session";
import { generateToken, hashToken, isWellFormedToken } from "@/lib/auth/tokens";
import { db } from "@/lib/db";
import { renderEmail, sendEmail } from "@/lib/email";
import { RESET_LINK_INVALID_MESSAGE } from "@/lib/validation/account";
import { clientAddressForAudit } from "@/server/admin/access/audit";
import { lockRowsForUpdate } from "@/server/db/dialect";
import { fail, ok, type ActionResult } from "@/types/action";

import { storeOwnPassword } from "./own-password";
import { checkRateLimits } from "./rate-limits";

const MINUTE_MS = 60_000;
/** A reset link works once, for this long after it was asked for. */
export const RESET_LINK_LIFETIME_MINUTES = 60;
const RESET_LINK_LIFETIME_MS = RESET_LINK_LIFETIME_MINUTES * MINUTE_MS;

/** Shown for every address, registered or not, so the form never reveals who has an account. */
export function resetRequestedMessage(email: string): string {
  return `If ${email} belongs to an account, a reset link is on its way. It works for ${RESET_LINK_LIFETIME_MINUTES} minutes.`;
}

interface ResetRecipient {
  email: string;
  firstName: string;
}

async function sendResetEmail(recipient: ResetRecipient, token: string): Promise<void> {
  const content = renderEmail({
    heading: "Choose a new password",
    paragraphs: [
      `Hello ${recipient.firstName},`,
      `Someone asked to reset the password of your ${STORE.name} account. If it was you, choose a new password with the button below. The link works once, within ${RESET_LINK_LIFETIME_MINUTES} minutes.`,
      "If it was not you, ignore this email. Your password stays as it is.",
    ],
    action: { label: "Choose a new password", url: routes.resetPassword(token) },
    footer: `You received this email because a password reset was requested for ${recipient.email}.`,
  });
  await sendEmail({ to: recipient.email, subject: `Reset your ${STORE.name} password`, ...content });
}

/**
 * Start a password reset. For a registered address a single-use link (only its hash is stored, older
 * links stop working) is emailed after the response is sent, so neither the answer nor its timing
 * depends on whether the account exists. A disabled account is treated as no account: no link, no
 * email, the same answer. A failed delivery is logged, never shown. Server Actions only.
 */
export async function requestPasswordReset(email: string): Promise<ActionResult> {
  const limited = await checkRateLimits([
    { limit: "resetRequestPerIp", subject: "ip" },
    { limit: "resetRequestPerEmail", subject: email },
  ]);
  if (limited) return limited;

  const user = await db.user.findUnique({
    where: { email },
    select: { id: true, email: true, firstName: true, disabledAt: true },
  });
  if (user && user.disabledAt === null) {
    const token = generateToken();
    await db.$transaction([
      db.passwordResetToken.deleteMany({ where: { userId: user.id } }),
      db.passwordResetToken.create({
        data: { tokenHash: hashToken(token), userId: user.id, expiresAt: new Date(Date.now() + RESET_LINK_LIFETIME_MS) },
      }),
    ]);
    after(() =>
      sendResetEmail(user, token).catch((error: unknown) => {
        console.error("[account] The password reset email could not be sent.", error);
      }),
    );
  }
  return ok(undefined, resetRequestedMessage(email));
}

/**
 * A link that still works: unused, unexpired, and of an account that is not disabled. Disabling
 * deletes the account's links as well; the account filter also covers a link read in between.
 */
function findUsableResetToken(token: string) {
  return db.passwordResetToken.findFirst({
    where: { tokenHash: hashToken(token), usedAt: null, expiresAt: { gt: new Date() }, user: { disabledAt: null } },
    select: { id: true, userId: true },
  });
}

/**
 * True when a reset link can still be used (exists, unused, not expired, its account not disabled).
 * Request-time data for the reset page: render the caller inside `<Suspense>`.
 */
export async function isPasswordResetLinkUsable(token: string): Promise<boolean> {
  await io();
  if (!isWellFormedToken(token)) return false;
  return (await findUsableResetToken(token)) !== null;
}

/**
 * Set a new password through a reset link. The link is claimed atomically (a second use fails, and so
 * does a claim once the account is disabled), every other link of the account is removed, and every
 * session of the account ends, so a stolen session cannot outlive the reset. The holder chose this
 * password, so a password change that staff asked for is done (storeOwnPassword: the flag is cleared,
 * and a staff account's change is recorded). Server Actions only.
 */
export async function resetPassword(input: { token: string; password: string }): Promise<ActionResult> {
  const limited = await checkRateLimits([{ limit: "resetPerIp", subject: "ip" }]);
  if (limited) return limited;
  if (!isWellFormedToken(input.token)) return fail("NOT_FOUND", RESET_LINK_INVALID_MESSAGE);

  const link = await findUsableResetToken(input.token);
  if (!link) return fail("NOT_FOUND", RESET_LINK_INVALID_MESSAGE);

  const passwordHash = await hashPassword(input.password);
  const ipAddress = await clientAddressForAudit();
  const isClaimed = await db.$transaction(async (tx) => {
    // The account's row before its link: an admin's password reset or disable writes the account, then
    // its sessions and links (src/server/admin/access/users-write.ts). Taking the link first would wait
    // on that write while it waits on the link, and PostgreSQL would end one of the two as a deadlock.
    await lockRowsForUpdate(tx, "User", [link.userId]);
    const claim = await tx.passwordResetToken.updateMany({
      where: { id: link.id, usedAt: null, user: { disabledAt: null } },
      data: { usedAt: new Date() },
    });
    if (claim.count !== 1) return false;
    // The claimed link is the proof, so any password the account has now is replaced.
    const change = { userId: link.userId, passwordHash, replaces: null, via: "reset_link", ipAddress } as const;
    if (!(await storeOwnPassword(tx, change))) return false;
    await tx.passwordResetToken.deleteMany({ where: { userId: link.userId, id: { not: link.id } } });
    return true;
  });
  if (!isClaimed) return fail("NOT_FOUND", RESET_LINK_INVALID_MESSAGE);

  await destroyAllSessions(link.userId);
  return ok(undefined, "Your password is changed. Sign in with the new one.");
}
