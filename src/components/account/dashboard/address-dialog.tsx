"use client";

import { startTransition, useActionState, useId, useRef, type FormEvent } from "react";

import { saveAddressAction } from "@/actions/account";
import { FormNotice, formNoticeMessage } from "@/components/account/form-notice";
import { AddressFields } from "@/components/checkout/address-fields";
import { addressDefaultsFrom, fieldError, type AddressDefaults } from "@/components/checkout/form-values";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { AddressDTO } from "@/types/account";
import { IDLE_FORM_STATE, type FormState } from "@/types/action";

import { ADDRESS_BOOK_GROUP, toAddressBookFormData, toAddressFieldErrors } from "./address-form-data";
import { useFocusFirstProblem } from "./use-focus-first-problem";

type AddressFormState = FormState<AddressDTO>;

const PHONE_MAX_LENGTH = 20;
const SAVED_FALLBACK_MESSAGE = "Address saved.";

export interface AddressDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The address to change, or null to add one. */
  address: AddressDTO | null;
  /** Starting values of a new address: the customer's name and the country they usually ship to. */
  newAddressDefaults: AddressDefaults;
  /** The book is empty: the first address becomes the default for shipping and billing. */
  isFirstAddress: boolean;
  /** ADDRESS_LABEL_MAX_LENGTH, passed from the server so the browser does not load the schemas. */
  labelMaxLength: number;
  onSaved: (message: string) => void;
}

interface DefaultChoice {
  isLocked: boolean;
  note?: string;
}

/** A default can only move by choosing another address, so the one that holds it shows it locked. */
function defaultChoice(isHeld: boolean, isFirstAddress: boolean): DefaultChoice {
  if (isFirstAddress) return { isLocked: true, note: "Your first address is the default for both." };
  if (isHeld) return { isLocked: true, note: "To move it, make another address the default." };
  return { isLocked: false };
}

/**
 * Adds or changes an address of the book in a dialog: a label, the postal fields of checkout, a
 * phone number for the carrier and the two defaults. It is remounted for every opening, so each
 * one starts clean. Errors come back under their fields and in one notice above the buttons.
 */
export function AddressDialog(props: AddressDialogProps) {
  const { open, onOpenChange, address, newAddressDefaults, isFirstAddress, labelMaxLength, onSaved } = props;
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const labelRef = useRef<HTMLInputElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  const [state, formAction, isPending] = useActionState<AddressFormState, FormData>(async (previous, formData) => {
    const next = await saveAddressAction(previous, toAddressBookFormData(formData));
    if (next.status === "success") onSaved(next.message ?? SAVED_FALLBACK_MESSAGE);
    return next;
  }, IDLE_FORM_STATE);
  useFocusFirstProblem(formRef, state, noticeRef);

  const errors = state.status === "error" ? state.fieldErrors : undefined;
  const notice = state.status === "error" ? formNoticeMessage(state) : undefined;
  const shipping = defaultChoice(address?.isDefaultShipping ?? false, isFirstAddress);
  const billing = defaultChoice(address?.isDefaultBilling ?? false, isFirstAddress);

  // Submitting through a transition keeps what was typed after a refused attempt (no form reset).
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPending) return;
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!isPending) onOpenChange(next);
      }}
      title={address ? "Edit address" : "Add an address"}
      description={
        address
          ? "Orders already placed keep the address they were sent to."
          : "Checkout offers every address you save here."
      }
      size="lg"
      initialFocusRef={labelRef}
      footer={
        <>
          <Button variant="secondary" disabled={isPending} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form={formId} isLoading={isPending}>
            Save address
          </Button>
        </>
      }
    >
      <form id={formId} ref={formRef} action={formAction} onSubmit={handleSubmit} noValidate className="flex flex-col gap-8">
        <input type="hidden" name="addressId" value={address?.id ?? ""} />
        <Field
          label="Label"
          hint="A short name to recognise it by at checkout, such as Home or Studio."
          error={fieldError(errors, "label")}
          isOptional
        >
          <Input ref={labelRef} name="label" defaultValue={address?.label ?? ""} maxLength={labelMaxLength} />
        </Field>
        <AddressFields
          group={ADDRESS_BOOK_GROUP}
          defaults={address ? addressDefaultsFrom(address) : newAddressDefaults}
          errors={toAddressFieldErrors(errors)}
        />
        <Field
          label="Phone"
          hint="Only for the carrier, if they need to reach you about a delivery."
          error={fieldError(errors, "phone")}
          isOptional
        >
          <Input
            type="tel"
            name="phone"
            autoComplete="shipping tel"
            defaultValue={address?.phone ?? ""}
            maxLength={PHONE_MAX_LENGTH}
          />
        </Field>
        <div className="border-t border-line pt-5">
          <fieldset className="flex flex-col">
            <legend className="mb-2 type-label text-fg-muted">Defaults</legend>
            <Checkbox
              name="isDefaultShipping"
              label="Default shipping address"
              description={shipping.note}
              defaultChecked={shipping.isLocked}
              disabled={shipping.isLocked}
            />
            <Checkbox
              name="isDefaultBilling"
              label="Default billing address"
              description={billing.note}
              defaultChecked={billing.isLocked}
              disabled={billing.isLocked}
            />
          </fieldset>
        </div>
        {notice ? (
          <FormNotice ref={noticeRef} tone="error">
            {notice}
          </FormNotice>
        ) : null}
      </form>
    </Dialog>
  );
}
