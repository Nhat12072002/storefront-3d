import type { ProductDetailDTO, VariantDTO } from "@/types/catalog";

/**
 * The selected variant lives in the URL so a shared link opens on the same colour and options.
 * `color` is the readable form that product cards and editorial links use; `variant` names one exact
 * variant when a colour alone is not enough (a finish or a size was chosen too).
 */
export const VARIANT_PARAM = "variant";
export const COLOR_PARAM = "color";

/** Anything with a `get` like URLSearchParams or ReadonlyURLSearchParams. */
export interface SearchParamReader {
  get: (name: string) => string | null;
}

/** The merchandised default, or the first variant. The catalog never returns a product without variants. */
export function getDefaultVariant(product: ProductDetailDTO): VariantDTO {
  return product.variants.find((variant) => variant.id === product.defaultVariantId) ?? product.variants[0];
}

/**
 * The variant of `colorKey` to show when the shopper picks that colour: the one with the same finish
 * and size as `current` when it exists, otherwise the colour's first buyable variant.
 */
export function variantForColor(
  product: ProductDetailDTO,
  colorKey: string,
  current: VariantDTO,
): VariantDTO | null {
  const ofColor = product.variants.filter((variant) => variant.colorKey === colorKey);
  if (ofColor.length === 0) return null;
  const sameOptions = ofColor.find((variant) => variant.finish === current.finish && variant.size === current.size);
  const colorOption = product.colors.find((color) => color.colorKey === colorKey);
  return sameOptions ?? ofColor.find((variant) => variant.id === colorOption?.variantId) ?? ofColor[0];
}

/** The variant a URL asks for, or null when it names none (or one this product does not have). */
export function resolveVariantFromParams(product: ProductDetailDTO, params: SearchParamReader): VariantDTO | null {
  const variantId = params.get(VARIANT_PARAM);
  const byId = variantId ? product.variants.find((variant) => variant.id === variantId) : undefined;
  if (byId) return byId;
  const colorKey = params.get(COLOR_PARAM);
  return colorKey ? variantForColor(product, colorKey, getDefaultVariant(product)) : null;
}

/**
 * The search string that names `variant`, keeping every other parameter (review page, sort). The
 * default variant needs no parameter; a colour that resolves to the variant on its own is written as
 * `?color=`, anything more specific as `?variant=`.
 */
export function variantSearch(product: ProductDetailDTO, variant: VariantDTO, current: string): string {
  const params = new URLSearchParams(current);
  params.delete(VARIANT_PARAM);
  params.delete(COLOR_PARAM);
  const defaultVariant = getDefaultVariant(product);
  if (variant.id !== defaultVariant.id) {
    const byColor = variantForColor(product, variant.colorKey, defaultVariant);
    if (byColor?.id === variant.id) params.set(COLOR_PARAM, variant.colorKey);
    else params.set(VARIANT_PARAM, variant.id);
  }
  const serialized = params.toString();
  return serialized ? `?${serialized}` : "";
}

/** "Leather pads", "6.5 in" or both: the options that tell variants of one colour apart. */
export function variantOptionLabel(variant: VariantDTO): string | null {
  const parts = [variant.finish, variant.size].filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join(", ") : null;
}
