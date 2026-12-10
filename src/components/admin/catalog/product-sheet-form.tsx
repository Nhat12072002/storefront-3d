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
import { ModelSection } from "./model-section";
import { PicturesSection } from "./pictures-section";
import type { SheetSectionProps } from "./sheet-context";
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
 */
export function ProductSheetForm({ sheet, options, limits }: ProductSheetFormProps) {
  const [variantDialog, setVariantDialog] = useState({ isOpen: false, key: 0 });
  const [isDirty, setIsDirty] = useState(false);
  const save: FormStateAction = async (previous, formData) => {
    const next = await saveProductAction(sheet.id, previous, formData);
    if (next.status === "success") toast({ tone: "success", title: next.message ?? SAVED_FALLBACK_MESSAGE });
    return next;
  };
  const { state, formAction, isPending, formRef, noticeRef, handleSubmit, fieldError, noticeMessage } = useActionForm(save);
  const section = (index: number): SheetSectionProps => ({ index, sheet, options, limits, fieldError });

  return (
    <>
      <form
        ref={formRef}
        action={formAction}
        onSubmit={handleSubmit}
        noValidate
        aria-label={`Product sheet of ${sheet.name}`}
        className="flex flex-col gap-10"
      >
        <ProductSection {...section(1)} />
        <StatusSection {...section(2)} />
        <PriceSection {...section(3)} />
        <VariantsSection
          {...section(4)}
          onAddVariant={() => setVariantDialog((current) => ({ isOpen: true, key: current.key + 1 }))}
        />
        <CopySection {...section(5)} />
        <DetailsSection {...section(6)} />
        <QuestionsSection {...section(7)} />
        <CollectionsSection {...section(8)} />
        <SearchSection {...section(9)} />
        <ModelSection {...section(10)} />
        <PicturesSection index={11} sheet={sheet} isSheetDirty={isDirty} />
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
      <AddVariantDialog
        key={variantDialog.key}
        open={variantDialog.isOpen}
        onOpenChange={(isOpen) => setVariantDialog((current) => ({ ...current, isOpen }))}
        productId={sheet.id}
        productSlug={sheet.slug}
        colors={options.colors}
        ownColorKeys={[...new Set(sheet.variants.map((variant) => variant.colorKey))]}
        limits={limits}
        onAdded={(message) => {
          setVariantDialog((current) => ({ ...current, isOpen: false }));
          toast({ tone: "success", title: message });
        }}
      />
    </>
  );
}
