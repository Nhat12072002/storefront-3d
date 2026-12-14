"use server";

import { refresh, updateTag } from "next/cache";

import { refused, refusedForm } from "@/actions/admin/refused";
import { authorize } from "@/lib/auth";
import { toFieldErrors } from "@/lib/validation/address";
import { orderActionSchema, orderNoteSchema, type OrderActionInput } from "@/lib/validation/admin/orders";
import { CHECK_FIELDS_MESSAGE } from "@/lib/validation/messages";
import { addAdminOrderNote, changeAdminOrder, type AdminOrderChange } from "@/server/admin";
import { ORDER_STEP_REQUIREMENT } from "@/server/admin/orders";
import { CacheTags, productTags } from "@/server/cache-tags";
import { fail, ok, type ActionResult, type FormState } from "@/types/action";

/*
 * The order sheet's actions: a step of the order's life (packing, shipping, delivery, a return, a
 * refund, a cancellation) and an internal note. Each one checks the staff member's permission before
 * it reads its input, validates it, and lets the service decide against the order as it is now. A
 * step is let in with any of the step keys; which one it needs depends on the order (cancelling a
 * paid order refunds it), so the service, which reads the order, checks the exact one.
 *
 * The customer's order pages, the tracking lookup, the order list and the navigation's counts are
 * request-time reads, never cached: re-rendering the route is what brings them up to date, and
 * `updateTag` does that as a side effect. A status change also expires the store's cached order
 * aggregates (`CacheTags.orders`) and, when units went back on the shelf, those products' pages and
 * listings. A refused step re-renders the sheet too, whatever refused it (the role, which may have
 * changed since the page loaded; the order, which moved on; or the payment provider, whose answer may
 * follow a payment the sheet does not show yet): the sheet is usually showing an older state, and its
 * steps and their wording must match the one it is in.
 */

function readText(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function expireOrderChange({ restockedProductSlugs }: AdminOrderChange): void {
  updateTag(CacheTags.orders);
  for (const slug of restockedProductSlugs) productTags(slug).forEach((tag) => updateTag(tag));
}

/**
 * One step on an order, from a button or a confirmation: `{ orderId, intent, expected }`, where
 * `expected` holds the statuses the sheet showed, with `reason` to cancel or refund, and `settledAs`
 * when staff confirmed the money already moved in the provider's dashboard.
 */
export async function changeOrderAction(input: OrderActionInput): Promise<ActionResult> {
  const auth = await authorize(ORDER_STEP_REQUIREMENT);
  if (!auth.ok) return refused(auth);
  const parsed = orderActionSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", CHECK_FIELDS_MESSAGE, toFieldErrors(parsed.error));

  const result = await changeAdminOrder(parsed.data);
  if (!result.ok) {
    refresh();
    return result;
  }
  expireOrderChange(result.data);
  return ok(undefined, result.message);
}

/**
 * The shipping form, for `useActionState`. Fields: orderId, expectedStatus, expectedPaymentStatus and
 * expectedFulfillmentStatus (hidden: the statuses the sheet showed), carrier, trackingNumber.
 */
export async function shipOrderAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const auth = await authorize("orders.fulfil");
  if (!auth.ok) return refusedForm(auth);
  const values = { carrier: readText(formData, "carrier"), trackingNumber: readText(formData, "trackingNumber") };
  const expected = {
    status: readText(formData, "expectedStatus"),
    paymentStatus: readText(formData, "expectedPaymentStatus"),
    fulfillmentStatus: readText(formData, "expectedFulfillmentStatus"),
  };
  const parsed = orderActionSchema.safeParse({ orderId: readText(formData, "orderId"), intent: "ship", expected, ...values });
  if (!parsed.success) {
    return { status: "error", message: CHECK_FIELDS_MESSAGE, fieldErrors: toFieldErrors(parsed.error), values };
  }

  const result = await changeAdminOrder(parsed.data);
  if (!result.ok) {
    refresh();
    return { status: "error", message: result.error.message, values };
  }
  expireOrderChange(result.data);
  return { status: "success", message: result.message };
}

/**
 * The note form of the timeline, for `useActionState`. Fields: orderId (hidden), note. A note
 * changes nothing the store shows, so only the sheet re-renders.
 */
export async function addOrderNoteAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const auth = await authorize("orders.note");
  if (!auth.ok) return refusedForm(auth);
  const values = { note: readText(formData, "note") };
  const parsed = orderNoteSchema.safeParse({ orderId: readText(formData, "orderId"), ...values });
  if (!parsed.success) {
    return { status: "error", message: CHECK_FIELDS_MESSAGE, fieldErrors: toFieldErrors(parsed.error), values };
  }

  const result = await addAdminOrderNote(parsed.data);
  if (!result.ok) return { status: "error", message: result.error.message, values };
  refresh();
  return { status: "success", message: result.message };
}
