"use server";

import { updateTag } from "next/cache";
import { RedirectType, redirect } from "next/navigation";

import { routes } from "@/config/routes";
import { getCurrentUser } from "@/lib/auth";
import { NEXT_PATH_PARAM, safeRedirectPath, signInAfterPasswordResetPath } from "@/lib/auth/redirect";
import { sessionUserTag } from "@/lib/auth/session";
import {
  forgotPasswordSchema,
  isFormChecked,
  readFormFields,
  readFormText,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
} from "@/lib/validation/account";
import { toFieldErrors } from "@/lib/validation/address";
import { CHECK_FIELDS_MESSAGE } from "@/lib/validation/messages";
import {
  endCustomerSession,
  registerCustomer,
  requestPasswordReset,
  resetPassword,
  signInWithPassword,
} from "@/server/account";
import { ok, type ActionResult, type FormState } from "@/types/action";

/*
 * Authentication actions. The form ones follow `useActionState(action, IDLE_FORM_STATE)`: they echo the
 * typed values back (never a password) and put each problem under its field. Signing in and signing up
 * end with a redirect to the page the visitor came from (`next`, same-origin paths only) or the account.
 * Those redirects replace the form's page in the history instead of pushing (the default in actions),
 * so Back skips it: a sign-in page reached again would only send the signed-in visitor on.
 */

function invalid(values: Record<string, string>, fieldErrors: Record<string, string[]>): FormState {
  return { status: "error", message: CHECK_FIELDS_MESSAGE, fieldErrors, values };
}

/** Fields: email, password, next (hidden). */
export async function signInAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const values = readFormFields(formData, ["email"]);
  const nextPath = safeRedirectPath(readFormText(formData, NEXT_PATH_PARAM), routes.account());
  const parsed = signInSchema.safeParse({ ...values, password: readFormText(formData, "password") });
  if (!parsed.success) return invalid(values, toFieldErrors(parsed.error));

  const result = await signInWithPassword(parsed.data);
  if (!result.ok) return { status: "error", message: result.error.message, values };
  updateTag(sessionUserTag(result.data.id));
  // The admin sends a staff member whose password someone else set to choose their own first. Going
  // there straight from here keeps the address bar on the page they land on: an admin page rendered by
  // this action would redirect again inside the same response, and the browser would show /admin.
  const destination = result.data.mustChooseNewPassword && isAdminPath(nextPath) ? routes.accountPasswordRequired() : nextPath;
  redirect(destination, RedirectType.replace);
}

/** Whether a same-origin path is the admin or a page in it. */
function isAdminPath(path: string): boolean {
  return /^\/admin(?:[/?#]|$)/.test(path);
}

/** Fields: firstName, lastName, email, password, marketingOptIn (checkbox), next (hidden). */
export async function signUpAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const text = readFormFields(formData, ["firstName", "lastName", "email"]);
  const marketingOptIn = isFormChecked(formData, "marketingOptIn");
  const values = { ...text, marketingOptIn: marketingOptIn ? "on" : "" };
  const nextPath = safeRedirectPath(readFormText(formData, NEXT_PATH_PARAM), routes.account());
  const parsed = signUpSchema.safeParse({ ...text, marketingOptIn, password: readFormText(formData, "password") });
  if (!parsed.success) return invalid(values, toFieldErrors(parsed.error));

  const result = await registerCustomer(parsed.data);
  if (!result.ok) {
    const { message, fieldErrors } = result.error;
    return { status: "error", message, fieldErrors, values };
  }
  updateTag(sessionUserTag(result.data.id));
  redirect(nextPath, RedirectType.replace);
}

/**
 * End this browser's session. The caller then loads a fresh page in place of the current one
 * (`window.location.replace`) so no account screen stays mounted in the background, or one step
 * back in the history, after signing out on a shared computer.
 */
export async function signOutAction(): Promise<ActionResult> {
  const user = await getCurrentUser();
  await endCustomerSession();
  if (user) updateTag(sessionUserTag(user.id));
  return ok(undefined, "You are signed out.");
}

/** Field: email. Answers the same way whether or not the address has an account. */
export async function requestPasswordResetAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const values = readFormFields(formData, ["email"]);
  const parsed = forgotPasswordSchema.safeParse(values);
  if (!parsed.success) return invalid(values, toFieldErrors(parsed.error));

  const result = await requestPasswordReset(parsed.data.email);
  if (!result.ok) return { status: "error", message: result.error.message, values };
  return { status: "success", message: result.message, values: { email: parsed.data.email } };
}

/** Fields: token (hidden), password. On success the visitor signs in again with the new password. */
export async function resetPasswordAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const parsed = resetPasswordSchema.safeParse({
    token: readFormText(formData, "token"),
    password: readFormText(formData, "password"),
  });
  if (!parsed.success) return invalid({}, toFieldErrors(parsed.error));

  const result = await resetPassword(parsed.data);
  if (!result.ok) return { status: "error", message: result.error.message };
  // The link is spent: Back from the sign-in page must not reopen its form.
  redirect(signInAfterPasswordResetPath(), RedirectType.replace);
}
