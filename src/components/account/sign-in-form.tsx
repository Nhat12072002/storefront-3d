"use client";

import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";

import { signInAction } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { ICON_PROPS } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { PASSWORD_MAX_LENGTH } from "@/lib/validation/account";

import { FormNotice, useActionForm } from "./form-notice";
import { PasswordInput } from "./password-input";

export interface SignInFormProps {
  /** The hidden `next` field: the page to return to, read from the URL on the server. */
  nextField: ReactNode;
  /** A message the page brings with it (the password was just reset), shown until the form has its own. */
  notice?: ReactNode;
}

/** Email and password. A refused attempt keeps the email and says why above the button. */
export function SignInForm({ nextField, notice }: SignInFormProps) {
  const { state, values, formAction, isPending, formRef, noticeRef, handleSubmit, fieldError, noticeMessage } =
    useActionForm(signInAction);

  return (
    <form ref={formRef} action={formAction} onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
      {nextField}
      <Field label="Email" error={fieldError("email")} isRequired>
        <Input
          name="email"
          type="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          defaultValue={values.email ?? ""}
        />
      </Field>
      <div className="flex flex-col gap-1">
        <Field label="Password" error={fieldError("password")} isRequired>
          <PasswordInput name="password" autoComplete="current-password" maxLength={PASSWORD_MAX_LENGTH} />
        </Field>
        <TextLink href={routes.forgotPassword()} className="inline-flex min-h-11 items-center self-start text-small">
          Forgot your password?
        </TextLink>
      </div>
      <div className="flex flex-col gap-6 pt-2">
        {state.status === "error" ? (
          <FormNotice ref={noticeRef} tone="error">
            {noticeMessage}
          </FormNotice>
        ) : (
          notice
        )}
        <Button
          type="submit"
          size="lg"
          className="w-full"
          isLoading={isPending}
          iconEnd={isPending ? undefined : <ArrowRight {...ICON_PROPS} className="size-4" />}
        >
          {isPending ? "Signing in" : "Sign in"}
        </Button>
      </div>
    </form>
  );
}
