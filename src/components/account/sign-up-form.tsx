"use client";

import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";

import { signUpAction } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { ICON_PROPS } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { NAME_MAX_LENGTH, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/validation/account";

import { FormNotice, useActionForm } from "./form-notice";
import { NEW_PASSWORD_HINT, PasswordInput } from "./password-input";

export interface SignUpFormProps {
  /** The hidden `next` field: the page to return to, read from the URL on the server. */
  nextField: ReactNode;
}

/**
 * Name, email, a new password and the letter opt-in. The account is created and signed in at once; a
 * refused attempt keeps everything typed and puts each problem under its field.
 */
export function SignUpForm({ nextField }: SignUpFormProps) {
  const { state, values, formAction, isPending, formRef, noticeRef, handleSubmit, fieldError, noticeMessage } =
    useActionForm(signUpAction);

  return (
    <form ref={formRef} action={formAction} onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
      {nextField}
      <div className="grid gap-6 sm:grid-cols-2 sm:gap-x-4">
        <Field label="First name" error={fieldError("firstName")} isRequired>
          <Input
            name="firstName"
            autoComplete="given-name"
            maxLength={NAME_MAX_LENGTH}
            defaultValue={values.firstName ?? ""}
          />
        </Field>
        <Field label="Last name" error={fieldError("lastName")} isRequired>
          <Input
            name="lastName"
            autoComplete="family-name"
            maxLength={NAME_MAX_LENGTH}
            defaultValue={values.lastName ?? ""}
          />
        </Field>
      </div>
      <Field label="Email" error={fieldError("email")} isRequired>
        <Input
          name="email"
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          defaultValue={values.email ?? ""}
        />
      </Field>
      <Field
        label="Password"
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
      <Checkbox
        name="marketingOptIn"
        defaultChecked={values.marketingOptIn === "on"}
        label="Send me the monthly letter"
        description="New makers, restocks and notes from the listening room. Unsubscribe with one click."
      />
      <div className="flex flex-col gap-6 border-t border-line pt-6">
        <p className="text-caption text-fg-muted">
          Creating an account means you accept the <TextLink href={routes.policy("terms")}>terms of sale</TextLink> and
          the <TextLink href={routes.policy("privacy")}>privacy policy</TextLink>.
        </p>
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
          {isPending ? "Creating your account" : "Create account"}
        </Button>
      </div>
    </form>
  );
}
