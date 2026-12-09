import type { BadgeTone } from "@/components/ui/badge";
import type { ProductCardDTO } from "@/types/catalog";

/** A card shows at most this many badges: two words over a picture still read, a row of chips does not. */
export const MAX_CARD_BADGES = 2;

export interface CardBadge {
  label: string;
  tone: BadgeTone;
}

type BadgeFacts = Pick<ProductCardDTO, "stockStatus" | "discountPercent" | "badge" | "isNew" | "isBestSeller">;

/**
 * The badges of a product card, most important first: sold out stands alone; then the sale with its
 * saving, the editorial badge ("Limited edition"), low stock, new and best seller.
 */
export function getCardBadges(product: BadgeFacts): CardBadge[] {
  if (product.stockStatus === "out_of_stock") return [{ label: "Sold out", tone: "error" }];

  const badges: CardBadge[] = [];
  if (product.discountPercent !== null && product.discountPercent > 0) {
    badges.push({ label: `Sale −${product.discountPercent}%`, tone: "strong" });
  }
  if (product.badge) badges.push({ label: product.badge, tone: "neutral" });
  if (product.stockStatus === "low_stock") badges.push({ label: "Low stock", tone: "warning" });
  if (product.isNew) badges.push({ label: "New", tone: "neutral" });
  if (product.isBestSeller) badges.push({ label: "Best seller", tone: "neutral" });
  return badges.slice(0, MAX_CARD_BADGES);
}

/** "01", "02"… for a zero-based position in a list. */
export function formatCardIndex(index: number): string {
  return String(index + 1).padStart(2, "0");
}
