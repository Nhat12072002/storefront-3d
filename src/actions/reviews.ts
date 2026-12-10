"use server";

import { updateTag } from "next/cache";

import { getCurrentUser } from "@/lib/auth";
import { toFieldErrors } from "@/lib/validation/address";
import { CHECK_FIELDS_MESSAGE } from "@/lib/validation/messages";
import { reviewInputSchema, type ReviewFormState } from "@/lib/validation/review";
import { CacheTags, productTags } from "@/server/cache-tags";
import { submitReview } from "@/server/reviews";

function readText(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/**
 * Review form for `useActionState`. Form fields: a hidden `productId`, `rating` (1 to 5),
 * `title` and `body`. Signed-out visitors get `code: "UNAUTHENTICATED"`.
 */
export async function submitReviewAction(
  _previousState: ReviewFormState,
  formData: FormData,
): Promise<ReviewFormState> {
  const values = {
    productId: readText(formData, "productId"),
    rating: readText(formData, "rating"),
    title: readText(formData, "title"),
    body: readText(formData, "body"),
  };

  const parsed = reviewInputSchema.safeParse(values);
  if (!parsed.success) {
    return {
      status: "error",
      code: "VALIDATION",
      message: CHECK_FIELDS_MESSAGE,
      fieldErrors: toFieldErrors(parsed.error),
      values,
    };
  }

  // Actions are public endpoints: the session is checked here, whatever the page already showed.
  const user = await getCurrentUser();
  if (!user) {
    return { status: "error", code: "UNAUTHENTICATED", message: "Sign in to write a review.", values };
  }

  const result = await submitReview(user, parsed.data);
  if (!result.ok) {
    const { code, message, fieldErrors } = result.error;
    return { status: "error", code, message, fieldErrors, values };
  }

  // The review list and summary, then everything that shows the product's rating (cards, detail page).
  const { productSlug, ...review } = result.data;
  updateTag(CacheTags.reviews(parsed.data.productId));
  productTags(productSlug).forEach((tag) => updateTag(tag));

  return { status: "success", message: result.message, data: review };
}
