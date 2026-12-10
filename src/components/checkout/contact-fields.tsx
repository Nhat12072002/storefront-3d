"use client";

import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

import { fieldError, type FieldErrors } from "./form-values";

const EMAIL_MAX_LENGTH = 254;
const PHONE_MAX_LENGTH = 20;

export interface ContactFieldsProps {
  defaultEmail: string;
  defaultPhone: string;
  errors?: FieldErrors;
}

/** Email (receipt and tracking link) and an optional phone number for the carrier. */
export function ContactFields({ defaultEmail, defaultPhone, errors }: ContactFieldsProps) {
  return (
    <div className="grid gap-x-gutter gap-y-6 sm:grid-cols-2">
      <Field
        label="Email"
        hint="We send the receipt and the tracking link here."
        error={fieldError(errors, "email")}
        isRequired
        className="sm:col-span-2"
      >
        <Input
          type="email"
          name="email"
          inputMode="email"
          autoComplete="email"
          spellCheck={false}
          defaultValue={defaultEmail}
          maxLength={EMAIL_MAX_LENGTH}
        />
      </Field>
      <Field
        label="Phone"
        hint="Only for questions about the delivery."
        error={fieldError(errors, "phone")}
        isOptional
        className="sm:col-span-2"
      >
        <Input type="tel" name="phone" autoComplete="tel" defaultValue={defaultPhone} maxLength={PHONE_MAX_LENGTH} />
      </Field>
    </div>
  );
}
