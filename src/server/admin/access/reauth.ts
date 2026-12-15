import "server-only";

import { DENY_MESSAGES } from "@/domain/access";
import { verifyPassword } from "@/lib/auth/password";
import { db } from "@/lib/db";
import { checkRateLimits } from "@/server/account/rate-limits";
import { fail, ok, type ActionResult } from "@/types/action";

import { recordRefusal, type AccessAttempt } from "./audit";

/**
 * Step-up (spec 6.7): the writes that raise someone's access, or reset, enable or delete an account,
 * ask the actor for their own password first, so a stolen or unattended session cannot make them. The
 * action calls this before withAccessChange, never inside it: bcrypt takes a few hundred milliseconds,
 * and the access-write lock must not wait on it.
 */

export const STEP_UP_REQUIRED_MESSAGE = "Enter your password to confirm.";
export const WRONG_STEP_UP_PASSWORD_MESSAGE = "That is not your password.";

/** The form field the confirm dialogs use for the actor's password. */
const PASSWORD_FIELD = "currentPassword";

/**
 * Check the actor's own password. Each check counts against `accessReauthPerUser`, before the
 * comparison, so guesses are bounded whatever the answer. A wrong password is recorded as a refusal of
 * `attempt`, best-effort. An empty one is a form that did not ask: nothing to count or record.
 */
export async function verifyActorPassword(actorId: string, password: string, attempt: AccessAttempt): Promise<ActionResult> {
  if (password.length === 0) {
    return fail("VALIDATION", STEP_UP_REQUIRED_MESSAGE, { [PASSWORD_FIELD]: [STEP_UP_REQUIRED_MESSAGE] });
  }
  const limited = await checkRateLimits([{ limit: "accessReauthPerUser", subject: actorId }]);
  if (limited) return limited;

  const actor = await db.user.findUnique({ where: { id: actorId }, select: { passwordHash: true } });
  if (await verifyPassword(password, actor?.passwordHash ?? null)) return ok();

  await recordRefusal(actorId, { ...attempt, reason: "wrong_password" });
  return fail("VALIDATION", DENY_MESSAGES.wrong_password, { [PASSWORD_FIELD]: [WRONG_STEP_UP_PASSWORD_MESSAGE] });
}
