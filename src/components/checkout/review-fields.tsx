"use client";

import { AlertCircle } from "lucide-react";
import { useState } from "react";

import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { ICON_PROPS } from "@/components/ui/icon";
import { TextLink } from "@/components/ui/text-link";
import { Textarea } from "@/components/ui/textarea";
import { routes } from "@/config/routes";

import { AddressFields } from "./address-fields";
import { fieldError, type AddressDefaults, type FieldErrors } from "./form-values";

/**
 * Mirrors CUSTOMER_NOTE_MAX_LENGTH in src/lib/validation/checkout.ts. Not imported: that module
 * would bring zod into the browser bundle for one number. The server enforces the real limit.
 */
const NOTE_MAX_LENGTH = 500;
const TERMS_ID = "checkout-terms";
const TERMS_ERROR_ID = `${TERMS_ID}-error`;
/** The Checkbox primitive names its description `${id}-description`. */
const TERMS_DESCRIPTION_ID = `${TERMS_ID}-description`;

export interface ReviewFieldsProps {
  errors?: FieldErrors;
  /** Echoed values after a failed submission (null before the first one). */
  values: Record<string, string> | undefined;
  billingDefaults: AddressDefaults;
}

function TermsCheckbox({ error, defaultChecked }: { error: string | null; defaultChecked: boolean }) {
  return (
    <div className="flex flex-col gap-1">
      <Checkbox
        id={TERMS_ID}
        name="acceptsTerms"
        defaultChecked={defaultChecked}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${TERMS_ERROR_ID} ${TERMS_DESCRIPTION_ID}` : TERMS_DESCRIPTION_ID}
        label="I accept the terms of sale"
        description={
          <>
            Read the{" "}
            <TextLink href={routes.policy("terms")}>
              terms of sale
            </TextLink>{" "}
            and the{" "}
            <TextLink href={routes.policy("returns")}>
              returns policy
            </TextLink>
            .
          </>
        }
      />
      {error ? (
        <p id={TERMS_ERROR_ID} className="flex items-start gap-2 pl-8 text-caption text-error">
          <AlertCircle {...ICON_PROPS} className="mt-px size-4 shrink-0" />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}

/**
 * The last questions before placing the order: where the invoice goes (the delivery address unless
 * the shopper says otherwise), an optional note for the courier, and the terms.
 */
export function ReviewFields({ errors, values, billingDefaults }: ReviewFieldsProps) {
  const [isBillingSame, setIsBillingSame] = useState(values ? values.billingSameAsShipping === "on" : true);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-6">
        <Checkbox
          name="billingSameAsShipping"
          checked={isBillingSame}
          onChange={(event) => setIsBillingSame(event.target.checked)}
          label="Bill to the delivery address"
        />
        {isBillingSame ? null : (
          <fieldset className="flex min-w-0 flex-col gap-6 border-t border-line pt-6">
            <legend className="sr-only">Billing address</legend>
            <p aria-hidden="true" className="type-label text-fg-muted">
              Billing address
            </p>
            <AddressFields group="billingAddress" defaults={billingDefaults} errors={errors} />
          </fieldset>
        )}
      </div>
      <Field
        label="Note for the courier"
        hint="Door codes, or where to leave the parcel."
        error={fieldError(errors, "customerNote")}
        isOptional
      >
        <Textarea name="customerNote" rows={3} maxLength={NOTE_MAX_LENGTH} defaultValue={values?.customerNote} />
      </Field>
      <TermsCheckbox error={fieldError(errors, "acceptsTerms")} defaultChecked={values?.acceptsTerms === "on"} />
    </div>
  );
}
