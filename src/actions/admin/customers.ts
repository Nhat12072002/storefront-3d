"use server";

import { updateTag } from "next/cache";

import { requireAdmin } from "@/lib/auth";
import { sessionUserTag } from "@/lib/auth/session";
import { customerIdSchema } from "@/lib/validation/admin/customers";
import { signOutCustomerEverywhere } from "@/server/admin";
import { fail, type ActionResult } from "@/types/action";

/*
 * Customer actions of the admin. Each one checks the admin before it reads its input (actions are
 * public endpoints), validates the id it is bound to, calls the customers service, then expires what
 * the change touched.
 */

/**
 * End every session of a customer, bound to them on the customer sheet. Expiring their session tag
 * drops the cached session read behind their pages, so they are signed out at once; the expiry also
 * re-renders the sheet, which then lists no devices. The service refuses the admin's own account.
 */
export async function signOutCustomerEverywhereAction(userId: string): Promise<ActionResult<{ signedOut: number }>> {
  await requireAdmin();
  const parsed = customerIdSchema.safeParse(userId);
  if (!parsed.success) return fail("VALIDATION", "This customer does not exist.");

  const result = await signOutCustomerEverywhere(parsed.data);
  if (result.ok) updateTag(sessionUserTag(parsed.data));
  return result;
}
