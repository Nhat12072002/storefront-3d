"use client";

import { useActionState, useRef } from "react";

import { changePasswordAction } from "@/actions/account";
import { FormNotice, formNoticeMessage } from "@/components/account/form-notice";
import { PasswordInput } from "@/components/account/password-input";
import { fieldError } from "@/components/checkout/form-values";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { IDLE_FORM_STATE, type FormState } from "@/types/action";

import { useFocusFirstProblem } from "./use-focus-first-problem";

export interface PasswordFormProps {
  /** The sign-in email, for password managers (a hidden username field). */
  email: string;
  /** PASSWORD_MIN_LENGTH and PASSWORD_MAX_LENGTH, passed from the server. */
  minLength: number;
  maxLength: number;
}

/**
 * Changes the password after checking the current one (changePasswordAction). Passwords are never
 * echoed back: React empties the fields after every submission. Success signs every other device
 * out, and the notice says so.
 */
export function PasswordForm({ email, minLength, maxLength }: PasswordFormProps) {
  const [state, formAction, isPending] = useActionState<FormState, FormData>(changePasswordAction, IDLE_FORM_STATE);
  const formRef = useRef<HTMLFormElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  useFocusFirstProblem(formRef, state, noticeRef);
  const errors = state.status === "error" ? state.fieldErrors : undefined;
  const notice = formNoticeMessage(state);

  return (
    <form ref={formRef} action={formAction} noValidate className="flex flex-col gap-6">
      {/* Tells password managers which account the new password belongs to. */}
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
      <Field label="Current password" error={fieldError(errors, "currentPassword")} isRequired>
        <PasswordInput name="currentPassword" autoComplete="current-password" maxLength={maxLength} />
      </Field>
      <Field
        label="New password"
        hint={`At least ${minLength} characters. A short sentence is easy to remember and hard to guess.`}
        error={fieldError(errors, "newPassword")}
        isRequired
      >
        <PasswordInput name="newPassword" autoComplete="new-password" minLength={minLength} maxLength={maxLength} />
      </Field>
      {state.status !== "idle" && notice ? (
        <FormNotice ref={noticeRef} tone={state.status === "success" ? "success" : "error"}>
          {notice}
        </FormNotice>
      ) : null}
      <div>
        <Button type="submit" variant="secondary" isLoading={isPending}>
          Change password
        </Button>
      </div>
    </form>
  );
}
