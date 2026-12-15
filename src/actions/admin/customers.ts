"use server";

import { updateTag } from "next/cache";

import { refused } from "@/actions/admin/refused";
import { authorize } from "@/lib/auth";
import { sessionUserTag } from "@/lib/auth/session";
import { customerIdSchema } from "@/lib/validation/admin/customers";
import { checkRateLimits } from "@/server/account/rate-limits";
import { signOutCustomerEverywhere } from "@/server/admin";
import { fail, type ActionResult } from "@/types/action";

/*
 * Customer actions of the admin. Each one checks its permission before it reads its input (actions
 * are public endpoints; a role without it is refused and its page re-rendered without the control),
 * validates the id it is bound to, calls the customers service, then expires what the change touched.
 */

/**
 * End every session of a customer, bound to them on the customer sheet (`customers.manage`). Ending
 * sessions is an access write, so it counts against the actor's budget of those before the service
 * takes the access-write lock. Expiring the customer's session tag drops the cached session read
 * behind their pages, so they are signed out at once; the expiry also re-renders the sheet, which
 * then lists no devices. The service refuses staff accounts, the actor's own among them.
 */
export async function signOutCustomerEverywhereAction(userId: string): Promise<ActionResult<{ signedOut: number }>> {
  const auth = await authorize("customers.manage");
  if (!auth.ok) return refused(auth);
  const parsed = customerIdSchema.safeParse(userId);
  if (!parsed.success) return fail("VALIDATION", "This customer does not exist.");
  const limited = await checkRateLimits([{ limit: "accessWritesPerActor", subject: auth.data.user.id }]);
  if (limited) return limited;

  const result = await signOutCustomerEverywhere(parsed.data);
  if (result.ok) updateTag(sessionUserTag(parsed.data));
  return result;
}
