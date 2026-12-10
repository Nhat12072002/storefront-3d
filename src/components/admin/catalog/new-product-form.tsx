"use client";

import { useState } from "react";

import { createProductAction } from "@/actions/admin/catalog";
import { FormNotice, useActionForm } from "@/components/account/form-notice";
import { AdminFormSection, AdminSaveBar } from "@/components/admin/kit";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Swatch } from "@/components/ui/swatch";
import { routes } from "@/config/routes";
import { slugify } from "@/lib/utils";
import type { CatalogLimits } from "@/lib/validation/admin/catalog";
import type { AdminOption, AdminProductFormOptions } from "@/server/admin";

import { ModelFields, type ModelFieldsValue } from "./model-fields";
import { MoneyInput } from "./sheet-sections";
import { suggestSku } from "./sku";

export interface NewProductFormProps {
  options: AdminProductFormOptions;
  /** CATALOG_LIMITS, passed from the server so the browser does not load the schemas. */
  limits: CatalogLimits;
}

function OptionList({ options, placeholder }: { options: readonly AdminOption[]; placeholder: string }) {
  return (
    <>
      <option value="">{placeholder}</option>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </>
  );
}

/**
 * What a product needs to exist: a name and slug, a brand and category, a price, a first variant in
 * a catalogue colour, and the family and shape its 3D model is drawn with. The slug, the SKU and the
 * family are suggested (from the name, the slug and colour, and the category's usual family) until
 * they are set by hand. Creating opens the new draft's sheet, where its pictures are rendered; the
 * store does not show it until it is published.
 */
export function NewProductForm({ options, limits }: NewProductFormProps) {
  const { state, formAction, isPending, formRef, noticeRef, handleSubmit, fieldError, noticeMessage } =
    useActionForm(createProductAction);
  const [name, setName] = useState("");
  const [typedSlug, setTypedSlug] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState("");
  const [chosenFamily, setChosenFamily] = useState<string | null>(null);
  const [chosenShape, setChosenShape] = useState<ModelFieldsValue | null>(null);
  const [colorKey, setColorKey] = useState("");
  const [typedSku, setTypedSku] = useState<string | null>(null);

  const slug = typedSlug ?? slugify(name).slice(0, limits.slug);
  const family = chosenFamily ?? options.familyByCategory[categoryId] ?? "";
  // The shape set by hand belongs to its family: another family starts at its own defaults.
  const model: ModelFieldsValue = { family, params: chosenShape?.family === family ? chosenShape.params : {} };
  const sku = typedSku ?? (slug && colorKey ? suggestSku([slug, colorKey]) : "");
  const swatch = options.colors.find((color) => color.key === colorKey);
  const colorOptions = options.colors.map((color) => ({ value: color.key, label: color.name }));

  return (
    <form
      ref={formRef}
      action={formAction}
      onSubmit={handleSubmit}
      noValidate
      aria-label="New product"
      className="flex flex-col gap-10"
    >
      <AdminFormSection
        index={1}
        id="new-product-identity"
        title="Product"
        description="Its name, its address in the store and where the shop files it."
      >
        <Field label="Name" error={fieldError("name")} isRequired>
          <Input
            name="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={limits.name}
            autoComplete="off"
          />
        </Field>
        <Field
          label="Slug"
          hint={`Its page will be ${routes.product(slug || "…")}. Suggested from the name until you change it.`}
          error={fieldError("slug")}
          isRequired
        >
          <Input
            name="slug"
            value={slug}
            onChange={(event) => setTypedSlug(event.target.value)}
            maxLength={limits.slug}
            autoComplete="off"
            spellCheck={false}
            className="type-figure"
          />
        </Field>
        <div className="grid gap-6 md:grid-cols-2">
          <Field label="Brand" error={fieldError("brandId")} isRequired>
            <Select name="brandId" defaultValue="">
              <OptionList options={options.brands} placeholder="Choose a brand" />
            </Select>
          </Field>
          <Field label="Category" error={fieldError("categoryId")} isRequired>
            <Select name="categoryId" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
              <OptionList options={options.categories} placeholder="Choose a category" />
            </Select>
          </Field>
        </div>
      </AdminFormSection>

      <AdminFormSection
        index={2}
        id="new-product-variant"
        title="Price and first variant"
        description="The store sells variants: the first one gives the product a colour, a SKU and its first units. Add more on its sheet."
      >
        <Field label="Price" hint="In US dollars." error={fieldError("basePrice")} isRequired>
          <MoneyInput name="basePrice" defaultValue="" />
        </Field>
        <Field label="Colour" hint="One of the catalogue's colours, with its name and swatch." error={fieldError("colorKey")} isRequired>
          <span className="flex items-center gap-3">
            {swatch ? <Swatch hex={swatch.hex} name={swatch.name} className="shrink-0" /> : null}
            <span className="min-w-0 flex-1">
              <Select name="colorKey" value={colorKey} onChange={(event) => setColorKey(event.target.value)}>
                <OptionList options={colorOptions} placeholder="Choose a colour" />
              </Select>
            </span>
          </span>
        </Field>
        <div className="grid gap-6 md:grid-cols-2">
          <Field label="SKU" hint="Suggested from the slug and the colour." error={fieldError("sku")} isRequired>
            <Input
              name="sku"
              value={sku}
              onChange={(event) => setTypedSku(event.target.value)}
              maxLength={limits.sku}
              autoComplete="off"
              spellCheck={false}
              className="type-figure uppercase"
            />
          </Field>
          <Field label="On the shelf" error={fieldError("stock")} isRequired>
            <Input name="stock" defaultValue="0" inputMode="numeric" autoComplete="off" className="type-figure" />
          </Field>
        </div>
      </AdminFormSection>

      <AdminFormSection
        index={3}
        id="new-product-model"
        title="3D model"
        description="The shape the 3D viewer and the picture renderer draw. Both can be changed later on its sheet, where its pictures are rendered."
      >
        <ModelFields
          families={options.families}
          familyParams={options.familyParams}
          value={model}
          onChange={(next) => {
            if (next.family !== family) setChosenFamily(next.family);
            setChosenShape(next);
          }}
          placeholder="Choose a family"
          familyHint="Suggested from the category: the family most of its products use."
          fieldError={fieldError}
        />
      </AdminFormSection>

      {state.status === "error" && noticeMessage ? (
        <FormNotice ref={noticeRef} tone="error">
          {noticeMessage}
        </FormNotice>
      ) : null}
      <AdminSaveBar
        saveLabel="Create draft"
        isPending={isPending}
        cancelHref={routes.adminProducts()}
        status="A draft until you publish it"
      />
    </form>
  );
}
