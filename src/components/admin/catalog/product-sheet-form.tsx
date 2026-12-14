"use client";

import { useState } from "react";

import { saveProductAction } from "@/actions/admin/catalog";
import { FormNotice, useActionForm, type FormStateAction } from "@/components/account/form-notice";
import { AdminSaveBar } from "@/components/admin/kit";
import { toast } from "@/components/ui/toast-store";
import { routes } from "@/config/routes";
import type { CatalogLimits } from "@/lib/validation/admin/catalog";
import type { AdminProductFormOptions, AdminProductSheet } from "@/server/admin";

import { AddVariantDialog } from "./add-variant-dialog";
import { ViewOnlyNote } from "./locked-note";
import { ModelSection } from "./model-section";
import { PicturesSection } from "./pictures-section";
import { ProductStockForm } from "./product-stock-form";
import type { FieldErrorOf, SheetSectionProps } from "./sheet-context";
import { DetailsSection, QuestionsSection } from "./sheet-details";
import {
  CollectionsSection,
  CopySection,
  PriceSection,
  ProductSection,
  SearchSection,
  StatusSection,
} from "./sheet-sections";
import { VariantsSection } from "./variant-rows";

const SAVED_FALLBACK_MESSAGE = "The product is saved.";

/** A sheet that does not save has no answer to show under its fields. */
const NO_FIELD_ERRORS: FieldErrorOf = () => undefined;

export interface ProductSheetFormProps {
  sheet: AdminProductSheet;
  options: AdminProductFormOptions;
  limits: CatalogLimits;
}

/**
 * The product sheet: every field the store prints and the 3D model it is drawn from, in numbered
 * sections, saved together. Errors land under their fields and focus moves to the first; a success
 * is confirmed in a toast and the page re-renders with what was stored, while the focus stays on the
 * save button. The pictures section renders and saves on its own buttons, from the saved sheet, so it
 * waits while the fields have unsaved changes. The add-variant dialog posts its own form, so it is
 * rendered after this one.
 *
 * What the role may change decides the rest (`sheet.access`, from the server): groups it may not
 * change are locked, each with a note; a role that may only count stock gets the stock form in place
 * of the variants, and the rest of the sheet, like the whole sheet of a role that may change nothing,
 * shows without a form or a save bar.
 */
export function ProductSheetForm({ sheet, options, limits }: ProductSheetFormProps) {
  const { access } = sheet;
  const isSaved = access.mode === "edit";
  const [variantDialog, setVariantDialog] = useState({ isOpen: false, key: 0 });
  const [isDirty, setIsDirty] = useState(false);
  const save: FormStateAction = async (previous, formData) => {
    const next = await saveProductAction(sheet.id, previous, formData);
    if (next.status === "success") toast({ tone: "success", title: next.message ?? SAVED_FALLBACK_MESSAGE });
    return next;
  };
  const { state, formAction, isPending, formRef, noticeRef, handleSubmit, fieldError, noticeMessage } = useActionForm(save);
  const section = (index: number): SheetSectionProps => ({
    index,
    sheet,
    options,
    limits,
    fieldError: isSaved ? fieldError : NO_FIELD_ERRORS,
  });

  const sections = (
    <>
      <ProductSection {...section(1)} />
      <StatusSection {...section(2)} />
      <PriceSection {...section(3)} />
      {access.mode === "stock" ? (
        <ProductStockForm index={4} sheet={sheet} />
      ) : (
        <VariantsSection
          {...section(4)}
          onAddVariant={() => setVariantDialog((current) => ({ isOpen: true, key: current.key + 1 }))}
        />
      )}
      <CopySection {...section(5)} />
      <DetailsSection {...section(6)} />
      <QuestionsSection {...section(7)} />
      <CollectionsSection {...section(8)} />
      <SearchSection {...section(9)} />
      <ModelSection {...section(10)} />
      <PicturesSection index={11} sheet={sheet} isSheetDirty={isDirty} />
    </>
  );

  return (
    <>
      {access.viewOnlyNote ? <ViewOnlyNote>{access.viewOnlyNote}</ViewOnlyNote> : null}
      {isSaved ? (
        <form
          ref={formRef}
          action={formAction}
          onSubmit={handleSubmit}
          noValidate
          aria-label={`Product sheet of ${sheet.name}`}
          className="flex flex-col gap-10"
        >
          {sections}
          {state.status === "error" && noticeMessage ? (
            <FormNotice ref={noticeRef} tone="error">
              {noticeMessage}
            </FormNotice>
          ) : null}
          <AdminSaveBar
            saveLabel="Save product"
            isPending={isPending}
            cancelHref={routes.adminProducts()}
            savedMarker={state.status === "success" ? state : null}
            onDirtyChange={setIsDirty}
          />
        </form>
      ) : (
        // Not a form: nothing here saves (the stock form, when there is one, is its own).
        <div className="flex flex-col gap-10">{sections}</div>
      )}
      {access.canAddVariant ? (
        <AddVariantDialog
          key={variantDialog.key}
          open={variantDialog.isOpen}
          onOpenChange={(isOpen) => setVariantDialog((current) => ({ ...current, isOpen }))}
          productId={sheet.id}
          productSlug={sheet.slug}
          colors={options.colors}
          ownColorKeys={[...new Set(sheet.variants.map((variant) => variant.colorKey))]}
          limits={limits}
          canSetPrice={access.canSetVariantPrice}
          canSetStock={access.canSetVariantStock}
          onAdded={(message) => {
            setVariantDialog((current) => ({ ...current, isOpen: false }));
            toast({ tone: "success", title: message });
          }}
        />
      ) : null}
    </>
  );
}
