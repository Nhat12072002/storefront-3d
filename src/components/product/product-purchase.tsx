"use client";

import { RotateCcw, ShieldCheck, Truck } from "lucide-react";
import Link from "next/link";

import { AddToCartButton, RatingStars, StockLabel, WishlistButton } from "@/components/commerce";
import { ICON_PROPS } from "@/components/ui/icon";
import { Price } from "@/components/ui/price";
import { Swatch } from "@/components/ui/swatch";
import { listingSearchParams, routes } from "@/config/routes";
import { POLICIES } from "@/config/store";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { ProductDetailDTO, VariantDTO } from "@/types/catalog";

import { variantForColor, variantOptionLabel } from "./lib/variant-selection";

const POLICY_ROWS = [
  { icon: Truck, text: `Free standard shipping over ${formatMoney(POLICIES.freeShippingThresholdCents)}` },
  { icon: RotateCcw, text: `${POLICIES.returnWindowDays}-day returns, collected from your door` },
  { icon: ShieldCheck, text: `${POLICIES.warrantyYears}-year warranty on materials and workmanship` },
] as const;

const OPTION_CLASSES =
  "relative inline-flex min-h-11 cursor-pointer items-center border px-4 text-small transition-colors duration-fast has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring";

interface ProductPurchaseProps {
  product: ProductDetailDTO;
  variant: VariantDTO;
  onSelect: (variant: VariantDTO) => void;
}

function OptionLegend({ label, value }: { label: string; value: string }) {
  return (
    <legend className="flex w-full items-baseline justify-between gap-4 type-label text-fg-muted">
      <span>{label}</span>
      <span className="text-fg">{value}</span>
    </legend>
  );
}

/** Colours as native radios drawn as swatches: arrow keys, labels and forms work as everywhere. */
function ColourField({ product, variant, onSelect }: ProductPurchaseProps) {
  if (product.colors.length < 2) return null;
  return (
    <fieldset className="border-t border-line pt-5">
      <OptionLegend label="Colour" value={variant.colorName} />
      <div className="mt-3 flex flex-wrap gap-1">
        {product.colors.map((color) => {
          const isSelected = color.colorKey === variant.colorKey;
          return (
            <label
              key={color.colorKey}
              className="relative inline-flex size-11 cursor-pointer items-center justify-center rounded-full has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring"
            >
              <input
                type="radio"
                name={`colour-${product.id}`}
                value={color.colorKey}
                checked={isSelected}
                onChange={() => {
                  const next = variantForColor(product, color.colorKey, variant);
                  if (next) onSelect(next);
                }}
                className="sr-only"
              />
              <Swatch hex={color.colorHex} isSelected={isSelected} className={cn(!color.isAvailable && "opacity-40")} />
              <span className="sr-only">
                {color.colorName}
                {color.isAvailable ? "" : ", sold out"}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Finish or size, when the chosen colour comes in more than one. */
function OptionField({ product, variant, onSelect }: ProductPurchaseProps) {
  const ofColour = product.variants.filter((candidate) => candidate.colorKey === variant.colorKey);
  const options = ofColour.flatMap((candidate) => {
    const label = variantOptionLabel(candidate);
    return label ? [{ variant: candidate, label }] : [];
  });
  if (options.length < 2) return null;

  return (
    <fieldset className="border-t border-line pt-5">
      <OptionLegend label={variant.size ? "Size" : "Finish"} value={variantOptionLabel(variant) ?? ""} />
      <div className="mt-3 flex flex-wrap gap-2">
        {options.map((option) => {
          const isSelected = option.variant.id === variant.id;
          const isSoldOut = option.variant.stock.available === 0;
          return (
            <label
              key={option.variant.id}
              className={cn(
                OPTION_CLASSES,
                isSelected ? "border-fg bg-fg text-stone" : "border-line-strong hover:border-fg",
                isSoldOut && !isSelected && "text-fg-muted line-through decoration-line-strong",
              )}
            >
              <input
                type="radio"
                name={`option-${product.id}`}
                value={option.variant.id}
                checked={isSelected}
                onChange={() => onSelect(option.variant)}
                className="sr-only"
              />
              {option.label}
              {isSoldOut ? <span className="sr-only">, sold out</span> : null}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/**
 * The buying column: maker and category, the name, the line, price and rating, the options, stock,
 * the add-to-cart and wishlist buttons, and the three promises.
 */
export function ProductPurchase({ product, variant, onSelect }: ProductPurchaseProps) {
  const isSoldOut = variant.stock.available === 0;
  const brandHref = `${routes.shop()}${listingSearchParams({ brands: [product.brand.slug] })}`;

  return (
    <div className="flex flex-col">
      <p className="flex items-center gap-3 type-label text-fg-muted">
        <Link href={brandHref} className="text-accent hover:underline">
          {product.brand.name}
        </Link>
        <span aria-hidden="true" className="h-px w-6 bg-current" />
        <Link href={routes.category(product.category.slug)} className="hover:text-fg">
          {product.category.name}
        </Link>
      </p>
      <h1 className="mt-5 text-headline">{product.name}</h1>
      <p className="mt-4 max-w-[34ch] text-lead text-fg-muted">{product.tagline}</p>
      <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
        <Price amount={variant.price} compareAt={variant.compareAtPrice} isDiscountShown size="lg" />
        {product.ratingCount > 0 ? (
          <>
            <span aria-hidden="true" className="h-5 w-px bg-line-strong" />
            <a href="#reviews" className="rounded-xs hover:opacity-80">
              <RatingStars value={product.ratingAverage} count={product.ratingCount} />
            </a>
          </>
        ) : null}
      </div>
      <div className="mt-10 flex flex-col gap-6">
        <ColourField product={product} variant={variant} onSelect={onSelect} />
        <OptionField product={product} variant={variant} onSelect={onSelect} />
      </div>
      <div className="mt-8 flex items-center justify-between gap-4 border-t border-line pt-5">
        <StockLabel status={variant.stock.status} quantity={variant.stock.available} />
        <span className="type-label text-fg-muted">{variant.sku}</span>
      </div>
      <div className="mt-5 flex items-stretch gap-3">
        <AddToCartButton
          variantId={variant.id}
          productName={product.name}
          disabled={isSoldOut}
          label={isSoldOut ? "Sold out" : "Add to cart"}
          size="lg"
          className="flex-1"
        />
        <WishlistButton productId={product.id} variantId={variant.id} productName={product.name} appearance="icon" />
      </div>
      <ul className="mt-8 flex flex-col border-t border-line">
        {POLICY_ROWS.map(({ icon: Icon, text }) => (
          <li key={text} className="flex items-center gap-3 border-b border-line py-3.5 text-small text-fg-muted">
            <Icon {...ICON_PROPS} className="size-4 shrink-0 text-fg" />
            {text}
          </li>
        ))}
      </ul>
      {product.collections.length > 0 ? (
        <p className="mt-6 type-label text-fg-muted">
          Part of{" "}
          {product.collections.map((collection, index) => (
            <span key={collection.slug}>
              {index > 0 ? ", " : null}
              <Link href={routes.collection(collection.slug)} className="text-fg underline decoration-line-strong underline-offset-4 hover:decoration-fg">
                {collection.name}
              </Link>
            </span>
          ))}
        </p>
      ) : null}
    </div>
  );
}
