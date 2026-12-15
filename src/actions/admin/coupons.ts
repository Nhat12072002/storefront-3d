"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";

import { refused, refusedForm } from "@/actions/admin/refused";
import { routes } from "@/config/routes";
import { authorize } from "@/lib/auth";
import { couponFormSchema, couponIdSchema, readCouponForm } from "@/lib/validation/admin/coupons";
import { toFieldErrors } from "@/lib/validation/address";
import { CHECK_FIELDS_MESSAGE } from "@/lib/validation/messages";
import { createCoupon, deleteCoupon, disableCoupon, updateCoupon, type SavedCoupon } from "@/server/admin";
import { fail, type ActionResult, type FormState } from "@/types/action";

/*
 * Coupon actions of the admin. Each one checks `coupons.manage` before it reads its input (actions
 * are public endpoints; a role without it is refused and its page re-rendered without the control),
 * validates it (the form with couponFormSchema, ids with couponIdSchema), calls the coupons service,
 * then shows the change.
 *
 * No cache entry holds a coupon, so there is no tag to expire: the cart and checkout look the code up
 * and evaluate it on every request (src/server/cart/coupons.ts, behind io()), and a change reaches
 * shoppers at their next cart or checkout render. The actions re-render the admin page that made the
 * change (`refresh`), which also drops the pages kept for back and forward, or open the new coupon.
 */

const UNKNOWN_COUPON_MESSAGE = "This coupon does not exist.";

/** Create a coupon; fields as in COUPON_FIELDS. On success, opens it. */
export async function createCouponAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const auth = await authorize("coupons.manage");
  if (!auth.ok) return refusedForm(auth);
  const { input, values } = readCouponForm(formData);
  const parsed = couponFormSchema.safeParse(input);
  if (!parsed.success) {
    return { status: "error", message: CHECK_FIELDS_MESSAGE, fieldErrors: toFieldErrors(parsed.error), values };
  }

  const result = await createCoupon(parsed.data);
  if (!result.ok) {
    return { status: "error", message: result.error.message, fieldErrors: result.error.fieldErrors, values };
  }
  redirect(routes.adminCoupon(result.data.id));
}

/**
 * Change a coupon, bound to it on its page; fields as in COUPON_FIELDS. A success echoes no values:
 * the page re-renders with the stored coupon, and the form shows what was saved (codes uppercased,
 * amounts as the store writes them).
 */
export async function updateCouponAction(couponId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const auth = await authorize("coupons.manage");
  if (!auth.ok) return refusedForm(auth);
  const { input, values } = readCouponForm(formData);
  const id = couponIdSchema.safeParse(couponId);
  if (!id.success) return { status: "error", message: UNKNOWN_COUPON_MESSAGE, values };
  const parsed = couponFormSchema.safeParse(input);
  if (!parsed.success) {
    return { status: "error", message: CHECK_FIELDS_MESSAGE, fieldErrors: toFieldErrors(parsed.error), values };
  }

  const result = await updateCoupon(id.data, parsed.data);
  if (!result.ok) {
    return { status: "error", message: result.error.message, fieldErrors: result.error.fieldErrors, values };
  }
  refresh();
  return { status: "success", message: result.message };
}

/** Switch a coupon off, bound to it on its page (ConfirmDialog). */
export async function disableCouponAction(couponId: string): Promise<ActionResult<SavedCoupon>> {
  const auth = await authorize("coupons.manage");
  if (!auth.ok) return refused(auth);
  const id = couponIdSchema.safeParse(couponId);
  if (!id.success) return fail("VALIDATION", UNKNOWN_COUPON_MESSAGE);

  const result = await disableCoupon(id.data);
  if (result.ok) refresh();
  return result;
}

/** Delete a coupon no order has used, bound to it on its page (ConfirmDialog, which then opens the list). */
export async function deleteCouponAction(couponId: string): Promise<ActionResult<SavedCoupon>> {
  const auth = await authorize("coupons.manage");
  if (!auth.ok) return refused(auth);
  const id = couponIdSchema.safeParse(couponId);
  if (!id.success) return fail("VALIDATION", UNKNOWN_COUPON_MESSAGE);

  const result = await deleteCoupon(id.data);
  if (result.ok) refresh();
  return result;
}
