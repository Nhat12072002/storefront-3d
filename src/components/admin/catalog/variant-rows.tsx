import { AlertCircle, Plus } from "lucide-react";

import { AdminFormSection, formatCountNoun } from "@/components/admin/kit";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { ICON_PROPS } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Radio } from "@/components/ui/radio";
import { Swatch } from "@/components/ui/swatch";
import { formatMoney } from "@/lib/money";
import type { AdminVariantRow } from "@/server/admin";

import { StockLevelBadge } from "./badges";
import { moneyInputValue } from "./labels";
import { LockedValues } from "./locked-note";
import {
  lockedChoiceProps,
  lockedTextProps,
  useSectionLock,
  type FieldErrorOf,
  type SectionLock,
  type SheetSectionProps,
} from "./sheet-context";
import { MoneyInput, SectionLockNote } from "./sheet-sections";

const UNIT_NOUN = { one: "unit", other: "units" };

/** "Leather · Large": what sets the variant apart besides its colour. */
export function variantDetail(variant: AdminVariantRow): string | null {
  const parts = [variant.finish, variant.size].filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join(" · ") : null;
}

/** The locks of a variant's fields: SKU and the default choice are details, then prices, then stock. */
interface VariantLocks {
  content: SectionLock | null;
  price: SectionLock | null;
  stock: SectionLock | null;
}

interface VariantRowProps {
  variant: AdminVariantRow;
  row: number;
  skuMaxLength: number;
  fieldError: FieldErrorOf;
  defaultError: string | undefined;
  locks: VariantLocks;
}

/**
 * One variant as a fieldset: its colour in the legend, then SKU, own prices and units on the shelf.
 * The count it was drawn with rides along (stockWas), so the save can tell an order took units
 * meanwhile; it is keyed by the count, so a re-render after a save carries the new one.
 */
function VariantRow({ variant, row, skuMaxLength, fieldError, defaultError, locks }: VariantRowProps) {
  const name = (field: string) => `variants.${row}.${field}`;
  const detail = variantDetail(variant);
  return (
    <li className="border-b border-line py-5">
      <fieldset className="flex min-w-0 flex-col gap-4">
        <legend className="mb-4 w-full">
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Swatch hex={variant.colorHex} size="sm" />
            <span className="text-body font-medium text-fg">{variant.colorName}</span>
            {detail ? <span className="text-small text-fg-muted">{detail}</span> : null}
            <StockLevelBadge level={variant.stockLevel} className="ml-auto" />
          </span>
        </legend>
        <input type="hidden" name="variants.id" value={variant.id} />
        <input key={variant.stock} type="hidden" name="variants.stockWas" defaultValue={variant.stock} />
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))]">
          <Field label="SKU" error={fieldError(name("sku"))} isRequired className="col-span-2 sm:col-span-1">
            <Input
              name="variants.sku"
              defaultValue={variant.sku}
              maxLength={skuMaxLength}
              autoComplete="off"
              spellCheck={false}
              {...lockedTextProps(locks.content, "type-figure uppercase")}
            />
          </Field>
          <Field label="Price" error={fieldError(name("price"))}>
            <MoneyInput name="variants.price" defaultValue={moneyInputValue(variant.price)} lock={locks.price} />
          </Field>
          <Field label="Compare-at" error={fieldError(name("compareAtPrice"))}>
            <MoneyInput name="variants.compareAtPrice" defaultValue={moneyInputValue(variant.compareAtPrice)} lock={locks.price} />
          </Field>
          <Field label="On the shelf" error={fieldError(name("stock")) ?? fieldError(name("stockWas"))} isRequired>
            <Input
              name="variants.stock"
              defaultValue={String(variant.stock)}
              inputMode="numeric"
              autoComplete="off"
              {...lockedTextProps(locks.stock, "type-figure")}
            />
          </Field>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
          <Radio
            name="defaultVariantId"
            value={variant.id}
            defaultChecked={variant.isDefault}
            label="Shown first"
            aria-invalid={defaultError && row === 0 ? true : undefined}
            {...lockedChoiceProps(locks.content)}
          />
          <p className="type-figure text-caption text-fg-muted">
            Sells at {formatMoney(variant.effectivePrice)}
            {variant.reserved > 0 ? ` · ${formatCountNoun(variant.reserved, UNIT_NOUN)} reserved` : null}
            {` · low stock at ${variant.lowStockThreshold} or fewer`}
          </p>
        </div>
      </fieldset>
    </li>
  );
}

export interface VariantsSectionProps extends SheetSectionProps {
  /** Opens the add-variant dialog, which lives outside this form (a form cannot hold another). Shown with products.edit. */
  onAddVariant: () => void;
}

export function VariantsSection({ index, sheet, limits, fieldError, onAddVariant }: VariantsSectionProps) {
  const defaultError = fieldError("defaultVariantId");
  const locks: VariantLocks = {
    content: useSectionLock(sheet.access.locks.content),
    price: useSectionLock(sheet.access.locks.price),
    stock: useSectionLock(sheet.access.locks.stock),
  };
  const defaultVariantId = sheet.variants.find((variant) => variant.isDefault)?.id;
  return (
    <AdminFormSection
      index={index}
      id="product-sheet-variants"
      title="Variants"
      description="Each colour, finish and size it comes in, with its own SKU and units on the shelf. A price left empty sells at the product's price."
    >
      {locks.content || locks.price || locks.stock ? (
        <div className="flex flex-col gap-2">
          <SectionLockNote lock={locks.content} />
          <SectionLockNote lock={locks.price} />
          <SectionLockNote lock={locks.stock} />
        </div>
      ) : null}
      {sheet.variants.length === 0 ? (
        <p className="border-y border-line py-5 text-small text-fg-muted">
          No variant yet. The store sells variants, so add one before publishing.
        </p>
      ) : (
        <ol className="flex flex-col border-t border-line">
          {sheet.variants.map((variant, row) => (
            <VariantRow
              key={variant.id}
              variant={variant}
              row={row}
              skuMaxLength={limits.sku}
              fieldError={fieldError}
              defaultError={defaultError}
              locks={locks}
            />
          ))}
        </ol>
      )}
      {locks.content && defaultVariantId ? <LockedValues name="defaultVariantId" values={[defaultVariantId]} /> : null}
      {defaultError ? (
        <p className="-mt-2 flex items-start gap-2 text-caption text-error">
          <AlertCircle {...ICON_PROPS} className="mt-px size-4 shrink-0" />
          <span>{defaultError}</span>
        </p>
      ) : null}
      {sheet.access.canAddVariant ? (
        <div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            isMagnetic={false}
            iconStart={<Plus {...ICON_PROPS} className="size-4" />}
            aria-haspopup="dialog"
            onClick={onAddVariant}
          >
            Add a variant
          </Button>
        </div>
      ) : null}
    </AdminFormSection>
  );
}
