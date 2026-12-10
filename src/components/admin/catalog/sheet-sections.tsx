import { AlertCircle } from "lucide-react";
import type { ReactNode } from "react";

import { AdminFormSection } from "@/components/admin/kit";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { ICON_PROPS } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { RadioCard, RadioGroup } from "@/components/ui/radio";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { routes } from "@/config/routes";
import type { ProductStatus } from "@/generated/prisma/enums";

import { moneyInputValue } from "./labels";
import { firstErrorUnder, type SheetSectionProps } from "./sheet-context";

/** A money box: the currency before the figure, a decimal keypad on phones. */
export function MoneyInput({ name, defaultValue }: { name: string; defaultValue: string }) {
  return (
    <Input
      name={name}
      defaultValue={defaultValue}
      inputMode="decimal"
      autoComplete="off"
      startIcon={<span className="type-figure text-small">$</span>}
      className="type-figure"
    />
  );
}

export function ProductSection({ index, sheet, options, limits, fieldError }: SheetSectionProps) {
  return (
    <AdminFormSection
      index={index}
      id="product-sheet-identity"
      title="Product"
      description="Its name, its address in the store and where the shop files it."
    >
      <Field label="Name" error={fieldError("name")} isRequired>
        <Input name="name" defaultValue={sheet.name} maxLength={limits.name} autoComplete="off" />
      </Field>
      <Field
        label="Slug"
        hint={`The end of its address in the store, ${routes.product(sheet.slug)}. Changing it moves the page: links to the old address stop working.`}
        error={fieldError("slug")}
        isRequired
      >
        <Input
          name="slug"
          defaultValue={sheet.slug}
          maxLength={limits.slug}
          autoComplete="off"
          spellCheck={false}
          className="type-figure"
        />
      </Field>
      <div className="grid gap-6 md:grid-cols-2">
        <Field label="Brand" error={fieldError("brandId")} isRequired>
          <Select name="brandId" defaultValue={sheet.brandId}>
            {options.brands.map((brand) => (
              <option key={brand.value} value={brand.value}>
                {brand.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Category" error={fieldError("categoryId")} isRequired>
          <Select name="categoryId" defaultValue={sheet.categoryId}>
            {options.categories.map((category) => (
              <option key={category.value} value={category.value}>
                {category.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
    </AdminFormSection>
  );
}

const STATUS_CHOICES: ReadonlyArray<{ value: ProductStatus; title: string; description: string }> = [
  { value: "DRAFT", title: "Draft", description: "Out of the store while you prepare it." },
  { value: "ACTIVE", title: "Active", description: "On sale in the store, with every variant that has stock." },
  {
    value: "ARCHIVED",
    title: "Archived",
    description: "Out of the store, kept for its orders and reviews. Choose draft or active to bring it back.",
  },
];

export function StatusSection({ index, sheet, limits, fieldError }: SheetSectionProps) {
  const statusError = fieldError("status");
  // Archiving has its own button and confirmation: the choice shows only to bring an archived product back.
  const choices = STATUS_CHOICES.filter((choice) => choice.value !== "ARCHIVED" || sheet.status === "ARCHIVED");
  return (
    <AdminFormSection
      index={index}
      id="product-sheet-status"
      title="Status"
      description="Whether the store sells it, and how the shop and the home page set it apart."
    >
      <RadioGroup legend="Status" isLegendHidden error={statusError}>
        <div className="grid gap-3 md:grid-cols-2">
          {choices.map((choice) => (
            <RadioCard
              key={choice.value}
              name="status"
              value={choice.value}
              defaultChecked={sheet.status === choice.value}
              title={choice.title}
              description={choice.description}
              aria-invalid={statusError ? true : undefined}
            />
          ))}
        </div>
      </RadioGroup>
      <Checkbox
        name="isFeatured"
        defaultChecked={sheet.isFeatured}
        label="Featured"
        description="Shown in the featured rail of the home page, best sellers first."
      />
      <Field
        label="Badge"
        hint="A word or two printed on its card, such as Limited edition."
        error={fieldError("badge")}
        isOptional
      >
        <Input name="badge" defaultValue={sheet.badge ?? ""} maxLength={limits.badge} autoComplete="off" />
      </Field>
    </AdminFormSection>
  );
}

export function PriceSection({ index, sheet, fieldError }: SheetSectionProps) {
  return (
    <AdminFormSection
      index={index}
      id="product-sheet-price"
      title="Price"
      description="What it sells at, in US dollars. A compare-at price above it shows the product as reduced."
    >
      <div className="grid gap-6 md:grid-cols-2">
        <Field label="Price" hint="Variants without a price of their own sell at this one." error={fieldError("basePrice")} isRequired>
          <MoneyInput name="basePrice" defaultValue={moneyInputValue(sheet.basePrice)} />
        </Field>
        <Field label="Compare-at price" hint="The former price, struck through beside it." error={fieldError("compareAtPrice")} isOptional>
          <MoneyInput name="compareAtPrice" defaultValue={moneyInputValue(sheet.compareAtPrice)} />
        </Field>
      </div>
    </AdminFormSection>
  );
}

export function CopySection({ index, sheet, limits, fieldError }: SheetSectionProps) {
  return (
    <AdminFormSection
      index={index}
      id="product-sheet-copy"
      title="Copy"
      description="What its page says. A draft saves without it; publishing needs the tagline, the description, the materials and the dimensions."
    >
      <Field label="Tagline" hint="One line under the name, on the card and the page." error={fieldError("tagline")}>
        <Input name="tagline" defaultValue={sheet.tagline} maxLength={limits.tagline} autoComplete="off" />
      </Field>
      <Field label="Description" hint="A blank line starts a new paragraph." error={fieldError("description")}>
        <Textarea name="description" defaultValue={sheet.description} maxLength={limits.description} rows={8} />
      </Field>
      <div className="grid gap-6 md:grid-cols-2">
        <Field label="Materials" error={fieldError("materials")}>
          <Input name="materials" defaultValue={sheet.materials} maxLength={limits.materials} autoComplete="off" />
        </Field>
        <Field label="Dimensions" hint="As the page prints them, such as 190 × 170 × 80 mm." error={fieldError("dimensions")}>
          <Input name="dimensions" defaultValue={sheet.dimensions} maxLength={limits.dimensions} autoComplete="off" />
        </Field>
      </div>
      <Field label="Weight" hint="In whole grams." error={fieldError("weightGrams")} isOptional>
        <Input
          name="weightGrams"
          defaultValue={sheet.weightGrams === null ? "" : String(sheet.weightGrams)}
          inputMode="numeric"
          autoComplete="off"
          className="type-figure md:max-w-48"
        />
      </Field>
    </AdminFormSection>
  );
}

/** A fieldset of checkboxes with the legend, error and hint of RadioGroup. */
function CheckboxGroup({ legend, hint, error, children }: { legend: string; hint: string; error?: string; children: ReactNode }) {
  return (
    <fieldset className="flex min-w-0 flex-col">
      <legend className="mb-2 text-small font-medium text-fg">{legend}</legend>
      {children}
      {error ? (
        <p className="mt-2 flex items-start gap-2 text-caption text-error">
          <AlertCircle {...ICON_PROPS} className="mt-px size-4 shrink-0" />
          <span>{error}</span>
        </p>
      ) : null}
      <p className="mt-2 text-caption text-fg-muted">{hint}</p>
    </fieldset>
  );
}

export function CollectionsSection({ index, sheet, options, limits, fieldError }: SheetSectionProps) {
  const collectionError = firstErrorUnder(fieldError, "collectionIds", options.collections.length);
  const chosen = new Set(sheet.collectionIds);
  return (
    <AdminFormSection
      index={index}
      id="product-sheet-collections"
      title="Collections and tags"
      description="Collections are the store's curated edits; tags are words search finds it by."
    >
      <CheckboxGroup legend="Collections" hint="A collection it joins lists it last." error={collectionError}>
        <div className="grid gap-x-6 md:grid-cols-2">
          {options.collections.map((collection, position) => (
            <Checkbox
              key={collection.value}
              name="collectionIds"
              value={collection.value}
              defaultChecked={chosen.has(collection.value)}
              label={collection.label}
              description={collection.isFeatured ? "Featured on the home page" : undefined}
              aria-invalid={collectionError && position === 0 ? true : undefined}
            />
          ))}
        </div>
      </CheckboxGroup>
      <Field label="Tags" hint="Separated by commas, such as wireless, over-ear." error={fieldError("tags")} isOptional>
        <Input name="tags" defaultValue={sheet.tags.join(", ")} maxLength={limits.tags} autoComplete="off" />
      </Field>
    </AdminFormSection>
  );
}

export function SearchSection({ index, sheet, limits, fieldError }: SheetSectionProps) {
  return (
    <AdminFormSection
      index={index}
      id="product-sheet-search"
      title="Search engines"
      description="The title and summary search results show. Left empty, the store uses the name and the tagline."
    >
      <Field label="Page title" hint={`Up to ${limits.seoTitle} characters.`} error={fieldError("seoTitle")} isOptional>
        <Input name="seoTitle" defaultValue={sheet.seoTitle ?? ""} maxLength={limits.seoTitle} autoComplete="off" />
      </Field>
      <Field label="Summary" hint={`Up to ${limits.seoDescription} characters.`} error={fieldError("seoDescription")} isOptional>
        <Textarea name="seoDescription" defaultValue={sheet.seoDescription ?? ""} maxLength={limits.seoDescription} rows={3} />
      </Field>
    </AdminFormSection>
  );
}
