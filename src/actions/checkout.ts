"use server";

import { refresh, updateTag } from "next/cache";
import { RedirectType, redirect } from "next/navigation";

import { getCurrentUser } from "@/lib/auth";
import { toFieldErrors } from "@/lib/validation/address";
import { placeOrderSchema, readPlaceOrderForm } from "@/lib/validation/checkout";
import { CHECK_FIELDS_MESSAGE } from "@/lib/validation/messages";
import { CacheTags, productTags } from "@/server/cache-tags";
import { placeOrder } from "@/server/checkout";
import type { FormState } from "@/types/action";
import type { PlaceOrderOutcome } from "@/types/order";

/**
 * Checkout form for `useActionState` (field names: see src/lib/validation/checkout.ts).
 *
 * On success it redirects: to the confirmation page (`routes.checkoutSuccess`) when the order is
 * confirmed at once (demo payments), or to the hosted payment page (Stripe Checkout). So it only ever
 * returns failures: field errors under the form's field names, a message, and the values to put back.
 * A failure re-renders the page too, so the cart, totals and shipping options shown are current.
 */
export async function placeOrderAction(
  _previousState: FormState<PlaceOrderOutcome>,
  formData: FormData,
): Promise<FormState<PlaceOrderOutcome>> {
  const { values, input } = readPlaceOrderForm(formData);
  const parsed = placeOrderSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors = toFieldErrors(parsed.error);
    return { status: "error", message: CHECK_FIELDS_MESSAGE, fieldErrors, values };
  }

  // Actions are public endpoints: the session is read here, whatever the page showed.
  const result = await placeOrder(await getCurrentUser(), input);
  if (!result.ok) {
    refresh();
    const { message, fieldErrors } = result.error;
    return { status: "error", message, fieldErrors, values };
  }

  // Stock changed for every product in the order; order aggregates changed too.
  const { outcome, productSlugs } = result.data;
  updateTag(CacheTags.orders);
  for (const slug of productSlugs) productTags(slug).forEach((tag) => updateTag(tag));
  // The confirmation replaces the spent checkout, whose cart is gone, so Back does not reopen it.
  if (outcome.kind === "confirmed") redirect(outcome.confirmationPath, RedirectType.replace);
  // The hosted payment page is pushed: Back from it returns to the checkout, as its cancel link does.
  redirect(outcome.redirectUrl, RedirectType.push);
}
