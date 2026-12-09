"use client";

import { useActionState, useRef } from "react";

import { updateProfileAction } from "@/actions/account";
import { FormNotice, formNoticeMessage } from "@/components/account/form-notice";
import { fieldError } from "@/components/checkout/form-values";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { AccountProfileDTO } from "@/types/account";
import { IDLE_FORM_STATE, type FormState } from "@/types/action";

import { useFocusFirstProblem } from "./use-focus-first-problem";

type ProfileFormState = FormState<AccountProfileDTO>;

const PHONE_MAX_LENGTH = 20;

export interface ProfileFormProps {
  profile: AccountProfileDTO;
  /** NAME_MAX_LENGTH of the account schemas, passed from the server so the browser does not load them. */
  nameMaxLength: number;
}

/**
 * Name, phone and the monthly letter, through updateProfileAction. It posts with the form action,
 * so it works before the page hydrates; after each submission React resets the fields to the values
 * the server echoed back, so a refused attempt keeps what was typed. The sign-in email is shown,
 * not edited.
 */
export function ProfileForm({ profile, nameMaxLength }: ProfileFormProps) {
  const [state, formAction, isPending] = useActionState<ProfileFormState, FormData>(updateProfileAction, IDLE_FORM_STATE);
  const formRef = useRef<HTMLFormElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  useFocusFirstProblem(formRef, state, noticeRef);

  const errors = state.status === "error" ? state.fieldErrors : undefined;
  const notice = formNoticeMessage(state);
  const values = state.values;
  const isOptedIn = values ? values.marketingOptIn === "on" : profile.marketingOptIn;

  return (
    <form ref={formRef} action={formAction} noValidate className="flex flex-col gap-6">
      <div className="grid gap-x-gutter gap-y-6 sm:grid-cols-2">
        <Field label="First name" error={fieldError(errors, "firstName")} isRequired>
          <Input
            name="firstName"
            autoComplete="given-name"
            defaultValue={values?.firstName ?? profile.firstName}
            maxLength={nameMaxLength}
          />
        </Field>
        <Field label="Last name" error={fieldError(errors, "lastName")} isRequired>
          <Input
            name="lastName"
            autoComplete="family-name"
            defaultValue={values?.lastName ?? profile.lastName}
            maxLength={nameMaxLength}
          />
        </Field>
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-small font-medium text-fg">Email</p>
        <p className="flex min-h-13 items-center rounded-xs border border-dashed border-line-strong px-4 text-body break-all text-fg-muted">
          {profile.email}
        </p>
        <p className="text-caption text-fg-muted">You sign in with this address. It cannot be changed here.</p>
      </div>
      <Field
        label="Phone"
        hint="Fills in checkout, for the carrier to reach you about a delivery."
        error={fieldError(errors, "phone")}
        isOptional
      >
        <Input
          type="tel"
          name="phone"
          autoComplete="tel"
          defaultValue={values?.phone ?? profile.phone ?? ""}
          maxLength={PHONE_MAX_LENGTH}
        />
      </Field>
      <Checkbox
        name="marketingOptIn"
        label="Send me the monthly letter"
        description="New makers, restocks and notes from the listening room. Stop at any time."
        defaultChecked={isOptedIn}
      />
      {state.status !== "idle" && notice ? (
        <FormNotice ref={noticeRef} tone={state.status === "success" ? "success" : "error"}>
          {notice}
        </FormNotice>
      ) : null}
      <div>
        <Button type="submit" isLoading={isPending}>
          Save details
        </Button>
      </div>
    </form>
  );
}
