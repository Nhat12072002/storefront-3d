"use client";

import { Badge } from "@/components/ui/badge";
import type { ProductCardDTO } from "@/types/catalog";

import { AddToCartButton } from "./add-to-cart-button";
import { ChooseOptionsLink } from "./choose-options-link";
import { formatCardIndex, getCardBadges } from "./product-card-badges";
import { WishlistButton } from "./wishlist-button";

interface OverlayProps {
  product: ProductCardDTO;
}

/** Top edge of the picture: the mono index and the badges on the left, the wishlist heart on the right. */
export function CardTopRow({ product, index }: OverlayProps & { index?: number }) {
  const badges = getCardBadges(product);

  return (
    <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2 @[16rem]:p-3">
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 pt-2.5 pl-1 @[16rem]:pl-1.5">
        {index !== undefined ? (
          <span className="type-label type-figure text-fg-muted">{formatCardIndex(index)}</span>
        ) : null}
        {badges.map((badge, position) => (
          <Badge
            key={badge.label}
            tone={badge.tone}
            // The second badge waits for a wider card: two chips do not fit a phone column.
            className={position > 0 ? "hidden @[15rem]:inline-flex" : undefined}
          >
            {badge.label}
          </Badge>
        ))}
      </div>
      <div className="relative z-raised">
        <WishlistButton productId={product.id} productName={product.name} />
      </div>
    </div>
  );
}

/**
 * The card's quick action. With a mouse it slides up from the foot of the picture while the card
 * is hovered or focused; on touch screens it is a plus in a circle that is always there. Products
 * with sizes or finishes to choose open the quick view instead of adding a guess.
 */
export function CardQuickAdd({ product }: OverlayProps) {
  const isChoiceNeeded = product.requiresOptionChoice;

  return (
    <>
      <div className="absolute inset-x-3 bottom-3 z-raised hidden translate-y-[calc((1_-_var(--card-on))_*_0.75rem)] opacity-(--card-on) transition-[opacity,translate] duration-slow ease-out pointer-fine:block @[16rem]:inset-x-4 @[16rem]:bottom-4">
        {isChoiceNeeded ? (
          <ChooseOptionsLink slug={product.slug} productName={product.name} className="w-full" />
        ) : (
          <AddToCartButton
            variantId={product.defaultVariantId}
            productName={product.name}
            size="sm"
            className="w-full"
          />
        )}
      </div>
      <div className="absolute right-2 bottom-2 z-raised pointer-fine:hidden">
        {isChoiceNeeded ? (
          <ChooseOptionsLink slug={product.slug} productName={product.name} appearance="icon" />
        ) : (
          <AddToCartButton variantId={product.defaultVariantId} productName={product.name} appearance="icon" />
        )}
      </div>
    </>
  );
}
