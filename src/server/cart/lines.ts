import "server-only";

import { getEffectivePrice } from "@/domain/catalog/pricing";
import { checkQuantity, describeQuantityProblem, reconcileLine, type ReconciledLine } from "@/domain/inventory";
import type { PricingLine } from "@/domain/pricing";
import { ProductStatus } from "@/generated/prisma/enums";
import { productImageView } from "@/lib/product-images";
import type { CartLineDTO } from "@/types/cart";

import type { CartLineRow, CartVariantRow } from "./cart-rows";

/** A stored cart line after it was checked against live stock, status and prices. */
export interface PricedLine {
  dto: CartLineDTO;
  /** False when the line is left out of the totals: sold out, or the product is no longer sold. */
  isPurchasable: boolean;
  /** Quantity stored on the line, before stock lowered it. */
  storedQuantity: number;
}

/** How messages name a variant: "Sotto One (Graphite · Leather pads)". */
export function describeCartItem(variant: Pick<CartVariantRow, "name" | "product">): string {
  return `${variant.product.name} (${variant.name})`;
}

export function isVariantForSale(variant: Pick<CartVariantRow, "product">): boolean {
  return variant.product.status === ProductStatus.ACTIVE;
}

/** What pickVariantImage reads: the variant's colour and its product's images, in display order. */
export interface VariantImageSource {
  colorKey: string;
  product: { images: readonly { url: string; colorKey: string | null }[] };
}

/** The cut-out of the variant's colour (its hero view first), else any image of the product. */
export function pickVariantImage(variant: VariantImageSource): string | null {
  const { images } = variant.product;
  const ofColor = images.filter((image) => image.colorKey === variant.colorKey);
  const image =
    ofColor.find((candidate) => productImageView(candidate) === "hero") ??
    ofColor[0] ??
    images.find((candidate) => candidate.colorKey === null) ??
    images[0];
  return image?.url ?? null;
}

function describeIssues(row: CartLineRow, reconciled: ReconciledLine): string | null {
  const itemName = describeCartItem(row.variant);
  if (reconciled.issues.includes("unavailable")) return `${itemName} is no longer sold. Remove it to check out.`;
  if (reconciled.issues.includes("out_of_stock")) return `${itemName} is sold out. Remove it to check out.`;
  if (!reconciled.issues.includes("quantity_reduced")) return null;
  const check = checkQuantity(row.quantity, row.variant.inventory);
  const problem = check.kind === "ok" ? "" : `${describeQuantityProblem(check, itemName)} `;
  return `${problem}The quantity was lowered to ${reconciled.quantity}.`;
}

function toCartLineDTO(row: CartLineRow, reconciled: ReconciledLine): CartLineDTO {
  const { variant } = row;
  const { product } = variant;
  const { price, compareAtPrice } = getEffectivePrice(variant, product);
  return {
    id: row.id,
    variantId: variant.id,
    productId: product.id,
    productSlug: product.slug,
    productName: product.name,
    brandName: product.brand.name,
    variantName: variant.name,
    colorName: variant.colorName,
    colorHex: variant.colorHex,
    finish: variant.finish,
    size: variant.size,
    sku: variant.sku,
    imageUrl: pickVariantImage(variant),
    unitPrice: price,
    compareAtPrice,
    quantity: reconciled.quantity,
    lineTotal: reconciled.isPurchasable ? price * reconciled.quantity : 0,
    maxQuantity: reconciled.availability.available,
    stockStatus: reconciled.availability.status,
    issues: reconciled.issues,
    issueMessage: describeIssues(row, reconciled),
  };
}

/** Re-validate a stored line. Never throws: problems become line issues with a message. */
export function priceCartLine(row: CartLineRow): PricedLine {
  const reconciled = reconcileLine({
    isProductActive: isVariantForSale(row.variant),
    stock: row.variant.inventory,
    quantity: row.quantity,
  });
  return { dto: toCartLineDTO(row, reconciled), isPurchasable: reconciled.isPurchasable, storedQuantity: row.quantity };
}

/** The lines that count towards the totals, in the shape the pricing rules take. */
export function toPricingLines(lines: readonly PricedLine[]): PricingLine[] {
  return lines
    .filter((line) => line.isPurchasable)
    .map((line) => ({ unitPrice: line.dto.unitPrice, quantity: line.dto.quantity }));
}
