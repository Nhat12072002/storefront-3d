"use client";

import { ArrowRight } from "lucide-react";
import { useEffect, useRef } from "react";

import { requestPasswordResetAction } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { ICON_PROPS } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";

import { FormNotice, useActionForm } from "./form-notice";

/**
 * One email field. The server answers the same way whether or not the address has an account, and that
 * answer takes the form's place, with the way back to the form for another address.
 */
export function ForgotPasswordForm() {
  const { state, values, formAction, isPending, formRef, noticeRef, handleSubmit, fieldError, noticeMessage, dismiss } =
    useActionForm(requestPasswordResetAction);
  const emailRef = useRef<HTMLInputElement>(null);
  const shouldFocusEmailRef = useRef(false);

  // "Use another email" removes the button that had focus; the field takes it.
  useEffect(() => {
    if (state.status !== "idle" || !shouldFocusEmailRef.current) return;
    shouldFocusEmailRef.current = false;
    emailRef.current?.select();
  }, [state.status]);

  if (state.status === "success") {
    return (
      <div className="flex flex-col items-start gap-8">
        <FormNotice ref={noticeRef} tone="success">
          <p>{noticeMessage}</p>
          <p className="mt-2 text-fg-muted">Nothing after a few minutes? Check the spam folder.</p>
        </FormNotice>
        <Button
          variant="secondary"
          onClick={() => {
            shouldFocusEmailRef.current = true;
            dismiss();
          }}
        >
          Use another email
        </Button>
      </div>
    );
  }

  return (
    <form ref={formRef} action={formAction} onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
      <Field label="Email" error={fieldError("email")} isRequired>
        <Input
          ref={emailRef}
          name="email"
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          defaultValue={values.email ?? ""}
        />
      </Field>
      <div className="flex flex-col gap-6 pt-2">
        {state.status === "error" ? (
          <FormNotice ref={noticeRef} tone="error">
            {noticeMessage}
          </FormNotice>
        ) : null}
        <Button
          type="submit"
          size="lg"
          className="w-full"
          isLoading={isPending}
          iconEnd={isPending ? undefined : <ArrowRight {...ICON_PROPS} className="size-4" />}
        >
          {isPending ? "Sending the link" : "Send reset link"}
        </Button>
      </div>
    </form>
  );
}
