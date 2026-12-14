"use client";

import { useId, useRef } from "react";

import { resetUserPasswordAction } from "@/actions/admin/users";
import { FormNotice, useActionForm } from "@/components/account/form-notice";
import { PasswordInput } from "@/components/account/password-input";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { PASSWORD_MAX_LENGTH } from "@/lib/validation/account";
import { USER_FIELDS } from "@/lib/validation/admin/users";
import type { FormState } from "@/types/action";

import { PasswordChoice } from "./password-choice";

const RESET_FALLBACK_MESSAGE = "The password is reset.";

export interface ResetPasswordDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
  name: string;
  /**
   * The reset went through. `password` is the generated one, to show once (OneTimeSecretDialog);
   * null when it was typed.
   */
  onReset: (result: { message: string; password: string | null }) => void;
}

/**
 * Set a new password for an account: generated or typed, then the actor's own password (step-up).
 * The generated password never enters the form's state: the wrapper hands it to `onReset` and keeps
 * only the answer's words. Remount it for every opening.
 */
export function ResetPasswordDialog({ open, onOpenChange, userId, name, onReset }: ResetPasswordDialogProps) {
  const formId = useId();
  const passwordRef = useRef<HTMLInputElement>(null);
  const action = async (previous: FormState, formData: FormData): Promise<FormState> => {
    const next = await resetUserPasswordAction(previous, formData);
    if (next.status !== "success") return { ...next, data: undefined };
    onReset({ message: next.message ?? RESET_FALLBACK_MESSAGE, password: next.data?.password ?? null });
    return { status: "success", message: next.message };
  };
  const { state, formAction, isPending, formRef, noticeRef, handleSubmit, fieldError, noticeMessage } = useActionForm(action);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!isPending) onOpenChange(next);
      }}
      title={`Reset ${name}'s password`}
      description="They are signed out everywhere. Staff must choose a new password before the admin opens."
      size="md"
      initialFocusRef={passwordRef}
      footer={
        <>
          <Button variant="secondary" size="sm" isMagnetic={false} disabled={isPending} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form={formId} size="sm" isMagnetic={false} isLoading={isPending}>
            Reset password
          </Button>
        </>
      }
    >
      <form id={formId} ref={formRef} action={formAction} onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
        <input type="hidden" name={USER_FIELDS.userId} value={userId} />
        <PasswordChoice fieldError={fieldError} isDisabled={isPending} />
        <Field label="Your password" hint="Setting a password needs your own." error={fieldError(USER_FIELDS.currentPassword)}>
          <PasswordInput
            ref={passwordRef}
            name={USER_FIELDS.currentPassword}
            autoComplete="current-password"
            maxLength={PASSWORD_MAX_LENGTH}
          />
        </Field>
        {state.status === "error" && noticeMessage ? (
          <FormNotice ref={noticeRef} tone="error">
            {noticeMessage}
          </FormNotice>
        ) : null}
      </form>
    </Dialog>
  );
}
