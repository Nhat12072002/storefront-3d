"use client";

import { saveProductStockAction } from "@/actions/admin/catalog";
import { FormNotice, useActionForm, type FormStateAction } from "@/components/account/form-notice";
import { AdminFormSection, formatCountNoun } from "@/components/admin/kit";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Swatch } from "@/components/ui/swatch";
import { toast } from "@/components/ui/toast-store";
import type { AdminProductSheet } from "@/server/admin";

import { StockLevelBadge } from "./badges";
import { variantDetail } from "./variant-rows";

const SAVED_FALLBACK_MESSAGE = "The stock is saved.";
const UNIT_NOUN = { one: "unit", other: "units" };

export interface ProductStockFormProps {
  /** The section's place in the sheet, printed "04": it stands where the variants section would. */
  index: number;
  sheet: AdminProductSheet;
}

/**
 * The stock form of a role that may count stock and change nothing else on the product (Warehouse):
 * each variant's units on the shelf, saved on their own, while the rest of the sheet is view only. As
 * on the full sheet, the count each row was drawn with rides along (stockWas), so a count an order
 * changed meanwhile comes back under its row instead of being overwritten; the page then shows the
 * count as it is, and saving again compares with that.
 */
export function ProductStockForm({ index, sheet }: ProductStockFormProps) {
  const save: FormStateAction = async (previous, formData) => {
    const next = await saveProductStockAction(sheet.id, previous, formData);
    if (next.status === "success") toast({ tone: "success", title: next.message ?? SAVED_FALLBACK_MESSAGE });
    return next;
  };
  const { state, formAction, isPending, formRef, noticeRef, handleSubmit, fieldError, noticeMessage } = useActionForm(save);

  return (
    <AdminFormSection
      index={index}
      id="product-sheet-stock"
      title="Variants and stock"
      description="Each colour, finish and size it comes in, with its units on the shelf. Count them here: the rest of the product is view only."
    >
      {sheet.variants.length === 0 ? (
        <p className="border-y border-line py-5 text-small text-fg-muted">
          No variant yet, so there is no stock to count.
        </p>
      ) : (
        <form
          ref={formRef}
          action={formAction}
          onSubmit={handleSubmit}
          noValidate
          aria-label={`Stock of ${sheet.name}`}
          className="flex flex-col gap-6"
        >
          <ol className="flex flex-col border-t border-line">
            {sheet.variants.map((variant, row) => {
              const detail = variantDetail(variant);
              const error = fieldError(`variants.${row}.stock`) ?? fieldError(`variants.${row}.stockWas`);
              return (
                <li key={variant.id} className="border-b border-line py-5">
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
                    <div className="grid grid-cols-2 items-end gap-4 xl:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))]">
                      <p className="col-span-2 flex flex-col gap-1 sm:col-span-1">
                        <span className="text-small font-medium text-fg">SKU</span>
                        <span className="type-figure text-body text-fg-muted">{variant.sku}</span>
                      </p>
                      <Field label="On the shelf" error={error} isRequired>
                        <Input
                          name="variants.stock"
                          defaultValue={String(variant.stock)}
                          inputMode="numeric"
                          autoComplete="off"
                          className="type-figure"
                        />
                      </Field>
                    </div>
                    <p className="type-figure text-caption text-fg-muted">
                      {variant.reserved > 0 ? `${formatCountNoun(variant.reserved, UNIT_NOUN)} reserved · ` : null}
                      {`low stock at ${variant.lowStockThreshold} or fewer`}
                    </p>
                  </fieldset>
                </li>
              );
            })}
          </ol>
          {state.status === "error" && noticeMessage ? (
            <FormNotice ref={noticeRef} tone="error">
              {noticeMessage}
            </FormNotice>
          ) : null}
          <div>
            <Button type="submit" size="sm" isLoading={isPending} isMagnetic={false}>
              Save stock
            </Button>
          </div>
        </form>
      )}
    </AdminFormSection>
  );
}
