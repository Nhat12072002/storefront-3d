"use client";

import { useState, type ReactNode } from "react";

import { FormNotice, useActionForm, type FormStateAction } from "@/components/account/form-notice";
import { AdminFormSection, AdminSaveBar } from "@/components/admin/kit";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioCard, RadioGroup } from "@/components/ui/radio";
import { Switch } from "@/components/ui/switch";
import { routes } from "@/config/routes";
import { STORE } from "@/config/store";
import { DiscountType } from "@/generated/prisma/enums";
import {
  COUPON_DESCRIPTION_MAX_LENGTH,
  COUPON_FIELDS,
  type CouponFieldName,
  type CouponFormValues,
} from "@/lib/validation/admin/coupons";
import { COUPON_CODE_MAX_LENGTH } from "@/lib/validation/cart";

import { DISCOUNT_TYPE_LABELS } from "./coupon-format";

/** "$": the store currency's sign, drawn inside the amount fields. */
const CURRENCY_SIGN =
  new Intl.NumberFormat(STORE.locale, { style: "currency", currency: STORE.currency })
    .formatToParts(0)
    .find((part) => part.type === "currency")?.value ?? STORE.currency;

const DISCOUNT_TYPE_NOTES: Readonly<Record<DiscountType, string>> = {
  [DiscountType.PERCENTAGE]: "A share of the items' subtotal, rounded to the cent.",
  [DiscountType.FIXED_AMOUNT]: "An amount off the items' subtotal, never more than it.",
  [DiscountType.FREE_SHIPPING]: "Every shipping method costs nothing.",
};

const DISCOUNT_TYPES = Object.values(DiscountType);

function isDiscountType(value: string): value is DiscountType {
  return DISCOUNT_TYPES.some((type) => type === value);
}

function CurrencySign() {
  return <span className="type-figure text-small">{CURRENCY_SIGN}</span>;
}

/** Field errors by name, and each field's starting text: what was posted, else the stored coupon. */
interface FieldSource {
  value: (name: CouponFieldName) => string;
  error: (name: CouponFieldName) => string | undefined;
}

interface SectionProps {
  source: FieldSource;
  /** Prefix of the sections' heading ids. */
  idPrefix: string;
}

function CodeSection({ source, idPrefix, isNew }: SectionProps & { isNew: boolean }) {
  return (
    <AdminFormSection
      index={1}
      id={`${idPrefix}-code`}
      title="Code"
      description="What shoppers type at the cart, and the line the cart shows once it applies."
    >
      <Field
        label="Code"
        isRequired
        error={source.error(COUPON_FIELDS.code)}
        hint={
          isNew
            ? "Letters, numbers, dashes and underscores. Saved in capitals."
            : "Letters, numbers, dashes and underscores. Carts holding the old code lose it when it changes; orders keep theirs."
        }
      >
        <Input
          name={COUPON_FIELDS.code}
          defaultValue={source.value(COUPON_FIELDS.code)}
          maxLength={COUPON_CODE_MAX_LENGTH}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          className="type-figure uppercase"
        />
      </Field>
      <Field
        label="Description"
        isOptional
        error={source.error(COUPON_FIELDS.description)}
        hint="Shown beside the code in the cart: “20% off orders of $300 or more”."
      >
        <Input
          name={COUPON_FIELDS.description}
          defaultValue={source.value(COUPON_FIELDS.description)}
          maxLength={COUPON_DESCRIPTION_MAX_LENGTH}
          autoComplete="off"
        />
      </Field>
    </AdminFormSection>
  );
}

/**
 * The kind of discount and its value. The value fields follow the kind chosen: a percentage takes a
 * percent and an optional cap, a fixed amount takes an amount, free shipping takes nothing. Each
 * kind's field starts from the stored value only when it is the stored kind, so switching from 20%
 * to a fixed amount never offers $20.
 */
function DiscountSection({ source, idPrefix }: SectionProps) {
  const storedType = source.value(COUPON_FIELDS.type);
  const [type, setType] = useState<DiscountType>(isDiscountType(storedType) ? storedType : DiscountType.PERCENTAGE);
  const valueDefault = type === storedType ? source.value(COUPON_FIELDS.value) : "";
  const typeError = source.error(COUPON_FIELDS.type);

  return (
    <AdminFormSection
      index={2}
      id={`${idPrefix}-discount`}
      title="Discount"
      description="Taken off the items before shipping and tax. Only one code applies to an order."
    >
      <RadioGroup legend="Kind" error={typeError}>
        <div className="grid gap-2 md:grid-cols-3">
          {DISCOUNT_TYPES.map((option) => (
            <RadioCard
              key={option}
              name={COUPON_FIELDS.type}
              value={option}
              checked={type === option}
              onChange={() => setType(option)}
              aria-invalid={typeError ? true : undefined}
              title={DISCOUNT_TYPE_LABELS[option]}
              description={DISCOUNT_TYPE_NOTES[option]}
            />
          ))}
        </div>
      </RadioGroup>
      {type === DiscountType.PERCENTAGE ? (
        <div className="grid gap-x-gutter gap-y-6 sm:grid-cols-2">
          <Field label="Percent off" isRequired error={source.error(COUPON_FIELDS.value)} hint="A whole number from 1 to 100.">
            <Input
              name={COUPON_FIELDS.value}
              defaultValue={valueDefault}
              inputMode="numeric"
              autoComplete="off"
              className="type-figure"
            />
          </Field>
          <Field
            label="Most it takes off"
            isOptional
            error={source.error(COUPON_FIELDS.maxDiscount)}
            hint="A cap on the discount, for large orders. Empty for no cap."
          >
            <Input
              name={COUPON_FIELDS.maxDiscount}
              defaultValue={source.value(COUPON_FIELDS.maxDiscount)}
              inputMode="decimal"
              autoComplete="off"
              startIcon={<CurrencySign />}
              className="type-figure"
            />
          </Field>
        </div>
      ) : null}
      {type === DiscountType.FIXED_AMOUNT ? (
        <Field
          label="Amount off"
          isRequired
          error={source.error(COUPON_FIELDS.value)}
          hint="In the store currency, like 25 or 24.50."
          className="sm:max-w-[calc(50%-var(--spacing-gutter)/2)]"
        >
          <Input
            name={COUPON_FIELDS.value}
            defaultValue={valueDefault}
            inputMode="decimal"
            autoComplete="off"
            startIcon={<CurrencySign />}
            className="type-figure"
          />
        </Field>
      ) : null}
      {type === DiscountType.FREE_SHIPPING ? (
        <p className="border border-dashed border-line-strong px-4 py-3 text-small text-fg-muted">
          Free shipping takes no amount. The order total drops by the shipping it would have cost.
        </p>
      ) : null}
    </AdminFormSection>
  );
}

function ConditionsSection({ source, idPrefix }: SectionProps) {
  return (
    <AdminFormSection
      index={3}
      id={`${idPrefix}-conditions`}
      title="Conditions"
      description="Days are whole days in UTC: a code works from the start of its first day to the end of its last."
    >
      <Field
        label="Minimum subtotal"
        isOptional
        error={source.error(COUPON_FIELDS.minSubtotal)}
        hint="What the items must come to before the discount. Empty for any order."
        className="sm:max-w-[calc(50%-var(--spacing-gutter)/2)]"
      >
        <Input
          name={COUPON_FIELDS.minSubtotal}
          defaultValue={source.value(COUPON_FIELDS.minSubtotal)}
          inputMode="decimal"
          autoComplete="off"
          startIcon={<CurrencySign />}
          className="type-figure"
        />
      </Field>
      <div className="grid gap-x-gutter gap-y-6 sm:grid-cols-2">
        <Field label="Starts on" isOptional error={source.error(COUPON_FIELDS.startsOn)} hint="Empty to start at once.">
          <Input
            type="date"
            name={COUPON_FIELDS.startsOn}
            defaultValue={source.value(COUPON_FIELDS.startsOn)}
            className="type-figure"
          />
        </Field>
        <Field label="Ends on" isOptional error={source.error(COUPON_FIELDS.endsOn)} hint="The last day it works. Empty for no end.">
          <Input
            type="date"
            name={COUPON_FIELDS.endsOn}
            defaultValue={source.value(COUPON_FIELDS.endsOn)}
            className="type-figure"
          />
        </Field>
      </div>
    </AdminFormSection>
  );
}

function usedSoFar(usageCount: number): string {
  if (usageCount === 0) return "Not used yet.";
  return usageCount === 1 ? "Used once so far." : `Used ${usageCount} times so far.`;
}

function LimitsSection({ source, idPrefix, usageCount }: SectionProps & { usageCount: number | null }) {
  return (
    <AdminFormSection
      index={4}
      id={`${idPrefix}-limits`}
      title="Limits"
      description="A use is an order placed with the code. Cancelling the order gives the use back; refunding it does not."
    >
      <div className="grid gap-x-gutter gap-y-6 sm:grid-cols-2">
        <Field
          label="Total uses"
          isOptional
          error={source.error(COUPON_FIELDS.usageLimit)}
          hint={`All shoppers together. Empty for no limit.${usageCount === null ? "" : ` ${usedSoFar(usageCount)}`}`}
        >
          <Input
            name={COUPON_FIELDS.usageLimit}
            defaultValue={source.value(COUPON_FIELDS.usageLimit)}
            inputMode="numeric"
            autoComplete="off"
            className="type-figure"
          />
        </Field>
        <Field
          label="Uses per customer"
          isOptional
          error={source.error(COUPON_FIELDS.perCustomerLimit)}
          hint="Counted by the email on the order. Empty for no limit."
        >
          <Input
            name={COUPON_FIELDS.perCustomerLimit}
            defaultValue={source.value(COUPON_FIELDS.perCustomerLimit)}
            inputMode="numeric"
            autoComplete="off"
            className="type-figure"
          />
        </Field>
      </div>
    </AdminFormSection>
  );
}

function AvailabilitySection({ source, idPrefix, note }: SectionProps & { note: ReactNode }) {
  return (
    <AdminFormSection index={5} id={`${idPrefix}-availability`} title="Availability" description={note}>
      <Switch
        name={COUPON_FIELDS.isActive}
        label="Shoppers can use it"
        defaultChecked={source.value(COUPON_FIELDS.isActive) === "on"}
      />
    </AdminFormSection>
  );
}

interface CouponSectionsProps extends SectionProps {
  usageCount: number | null;
  availabilityNote: ReactNode;
}

/** The form's five sections, in order: what the editable form and the view-only sheet both show. */
function CouponSections({ source, idPrefix, usageCount, availabilityNote }: CouponSectionsProps) {
  return (
    <>
      <CodeSection source={source} idPrefix={idPrefix} isNew={usageCount === null} />
      <DiscountSection source={source} idPrefix={idPrefix} />
      <ConditionsSection source={source} idPrefix={idPrefix} />
      <LimitsSection source={source} idPrefix={idPrefix} usageCount={usageCount} />
      <AvailabilitySection source={source} idPrefix={idPrefix} note={availabilityNote} />
    </>
  );
}

export interface CouponFormViewProps {
  /** The stored coupon's values (couponFormValues). */
  defaults: CouponFormValues;
  /** Prefix of the sections' heading ids: unique per page instance. */
  idPrefix: string;
  /** Uses so far, for the limit's hint. */
  usageCount: number;
  /** What the availability section says about this coupon. */
  availabilityNote: ReactNode;
}

/**
 * The coupon as the form shows it, for a role that may see coupons but not change them: the same
 * sections with the stored values, every control disabled by the fieldset, and no save bar. There is
 * no form and no action behind it, so nothing here can post.
 */
export function CouponFormView({ defaults, idPrefix, usageCount, availabilityNote }: CouponFormViewProps) {
  const source: FieldSource = { value: (name) => defaults[name], error: () => undefined };
  return (
    <fieldset disabled className="flex min-w-0 flex-col gap-10 xl:gap-12">
      <CouponSections source={source} idPrefix={idPrefix} usageCount={usageCount} availabilityNote={availabilityNote} />
    </fieldset>
  );
}

export interface CouponFormProps {
  /** createCouponAction, or updateCouponAction bound to the coupon. */
  action: FormStateAction;
  /** The fields' starting values: NEW_COUPON_VALUES, or the stored coupon's (couponFormValues). */
  defaults: CouponFormValues;
  /**
   * Changes whenever the stored coupon does (its updatedAt): the fields start over from it after a
   * save, so they show what was stored (the code in capitals, amounts as the store writes them).
   */
  version: string;
  /** Prefix of the sections' heading ids: unique per page instance. */
  idPrefix: string;
  /** Uses so far, for the limit's hint; null for a new coupon. */
  usageCount: number | null;
  /** What the availability section says: how switching it off plays out for this coupon. */
  availabilityNote: ReactNode;
  /** "Create coupon", "Save coupon". */
  saveLabel: string;
}

/**
 * The coupon form, for a new code and for a stored one: code and description, the discount, the
 * conditions (minimum subtotal, first and last day), the limits and the switch. Every rule is
 * checked on the server (couponFormSchema, then the code's uniqueness and the uses already made);
 * each problem comes back under its field and focus moves to the first. A refused attempt keeps
 * what was typed.
 */
export function CouponForm({ action, defaults, version, idPrefix, usageCount, availabilityNote, saveLabel }: CouponFormProps) {
  const { state, values, formAction, isPending, formRef, noticeRef, handleSubmit, fieldError, noticeMessage } =
    useActionForm(action);
  const source: FieldSource = {
    value: (name) => values[name] ?? defaults[name],
    error: fieldError,
  };

  return (
    <form ref={formRef} action={formAction} onSubmit={handleSubmit} noValidate className="flex flex-col">
      <div key={version} className="flex flex-col gap-10 xl:gap-12">
        <CouponSections source={source} idPrefix={idPrefix} usageCount={usageCount} availabilityNote={availabilityNote} />
      </div>
      {state.status !== "idle" && noticeMessage ? (
        <FormNotice ref={noticeRef} tone={state.status === "success" ? "success" : "error"} className="mt-10">
          {noticeMessage}
        </FormNotice>
      ) : null}
      <AdminSaveBar
        saveLabel={saveLabel}
        isPending={isPending}
        cancelHref={routes.adminCoupons()}
        savedMarker={state.status === "success" ? state : null}
      />
    </form>
  );
}
