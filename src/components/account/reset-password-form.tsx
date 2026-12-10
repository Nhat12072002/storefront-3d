"use client";

import { ArrowRight } from "lucide-react";
import type { Ref } from "react";

import { resetPasswordAction } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { Field } from "@/components/ui/field";
import { ICON_PROPS } from "@/components/ui/icon";
import { routes } from "@/config/routes";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, RESET_LINK_INVALID_MESSAGE } from "@/lib/validation/account";

import { FormNotice, useActionForm } from "./form-notice";
import { NEW_PASSWORD_HINT, PasswordInput } from "./password-input";

const PROBLEMS = {
  missing: {
    label: "No reset link",
    title: "This page opens from a reset email.",
    body: () => "Ask for a reset link with the email address of your account, then open the link in that email.",
    action: "Ask for a reset link",
  },
  expired: {
    label: "Link expired",
    title: "This link no longer works.",
    body: (lifetimeMinutes: number) =>
      `Reset links work once, within ${lifetimeMinutes} minutes, and a newer request replaces them. Ask for a new link and open the latest email.`,
    action: "Ask for a new link",
  },
} as const;

export interface ResetLinkProblemProps {
  /** missing: the page was opened without a link; expired: the link is used, replaced or too old. */
  reason: keyof typeof PROBLEMS;
  /** How long a reset link works, from the server. */
  lifetimeMinutes: number;
  /** Focus lands here when a link stops working while its form is open. */
  ref?: Ref<HTMLDivElement>;
}

/** What stands in for the form when there is no usable link: why, and the way to a new one. */
export function ResetLinkProblem({ reason, lifetimeMinutes, ref }: ResetLinkProblemProps) {
  const problem = PROBLEMS[reason];
  return (
    <div ref={ref} tabIndex={-1} className="flex flex-col items-start gap-5 focus-visible:outline-offset-8">
      <p className="flex items-center gap-3 type-label text-error">
        <span aria-hidden="true" className="size-2.5 rounded-full bg-error" />
        {problem.label}
      </p>
      <h2 className="text-title">{problem.title}</h2>
      <p className="max-w-[44ch] text-body text-fg-muted">{problem.body(lifetimeMinutes)}</p>
      <ButtonLink
        href={routes.forgotPassword()}
        size="lg"
        className="mt-3"
        iconEnd={<ArrowRight {...ICON_PROPS} className="size-4" />}
      >
        {problem.action}
      </ButtonLink>
    </div>
  );
}

export interface ResetPasswordFormProps {
  /** The token from the emailed link, checked on the server before this form is shown. */
  token: string;
  /** How long a reset link works, from the server. */
  lifetimeMinutes: number;
}

/**
 * The new password, posted with the link's token. Success signs every device out and leads to the
 * sign-in page with a confirmation. A link that stops working in the meantime (used in another tab,
 * replaced by a newer request) swaps the form for the way to ask for a new one.
 */
export function ResetPasswordForm({ token, lifetimeMinutes }: ResetPasswordFormProps) {
  const { state, formAction, isPending, formRef, noticeRef, handleSubmit, fieldError, noticeMessage } =
    useActionForm(resetPasswordAction);
  // The token travels in a hidden field: its problems belong to the link, not to a field.
  const message = fieldError("token") ?? noticeMessage;

  if (state.status === "error" && message === RESET_LINK_INVALID_MESSAGE) {
    return <ResetLinkProblem ref={noticeRef} reason="expired" lifetimeMinutes={lifetimeMinutes} />;
  }

  return (
    <form ref={formRef} action={formAction} onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
      <input type="hidden" name="token" value={token} />
      <Field
        label="New password"
        hint={fieldError("password") ? undefined : NEW_PASSWORD_HINT}
        error={fieldError("password")}
        isRequired
      >
        <PasswordInput
          name="password"
          autoComplete="new-password"
          minLength={PASSWORD_MIN_LENGTH}
          maxLength={PASSWORD_MAX_LENGTH}
        />
      </Field>
      <div className="flex flex-col gap-6 pt-2">
        {state.status === "error" ? (
          <FormNotice ref={noticeRef} tone="error">
            {message}
          </FormNotice>
        ) : null}
        <Button
          type="submit"
          size="lg"
          className="w-full"
          isLoading={isPending}
          iconEnd={isPending ? undefined : <ArrowRight {...ICON_PROPS} className="size-4" />}
        >
          {isPending ? "Saving the password" : "Save new password"}
        </Button>
      </div>
    </form>
  );
}
