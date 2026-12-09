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

type IndexedOverlayProps = OverlayProps & { index?: number };

function CardIndex({ index }: { index: number }) {
  return <span className="type-label type-figure text-fg-muted">{formatCardIndex(index)}</span>;
}

/**
 * Top edge of the picture: the mono index and the badges on the left, the wishlist heart on the
 * right. On a compact tile (a phone column) the index and badges move under the picture into
 * CardCaption: the chips wrap onto a second line there and would cover a tall cut-out.
 */
export function CardTopRow({ product, index }: IndexedOverlayProps) {
  const badges = getCardBadges(product);

  return (
    <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2 @[16rem]:p-3">
      <div className="hidden min-w-0 flex-wrap items-center gap-x-3 gap-y-1 pt-2.5 pl-1 @[15rem]:flex @[16rem]:pl-1.5">
        {index !== undefined ? <CardIndex index={index} /> : null}
        {badges.map((badge) => (
          <Badge key={badge.label} tone={badge.tone}>
            {badge.label}
          </Badge>
        ))}
      </div>
      <div className="relative z-raised ml-auto">
        <WishlistButton productId={product.id} productName={product.name} />
      </div>
    </div>
  );
}

/**
 * The index and the first badge of a compact tile, on one line under the picture. Every card of a
 * list has an index, so the line keeps the cards of a row aligned whether they carry a badge or not.
 */
export function CardCaption({ product, index }: IndexedOverlayProps) {
  const [badge] = getCardBadges(product);
  if (index === undefined && !badge) return null;

  return (
    <div className="mt-2 flex min-h-6 flex-wrap items-center gap-x-3 gap-y-1 @[15rem]:hidden">
      {index !== undefined ? <CardIndex index={index} /> : null}
      {badge ? <Badge tone={badge.tone}>{badge.label}</Badge> : null}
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
