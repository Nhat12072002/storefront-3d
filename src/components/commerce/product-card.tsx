"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Price } from "@/components/ui/price";
import { routes } from "@/config/routes";
import { cn } from "@/lib/utils";
import type { ProductCardDTO } from "@/types/catalog";

import { CardCaption, CardQuickAdd, CardTopRow } from "./product-card-overlay";
import { ProductCardMedia } from "./product-card-media";
import { ProductCardSwatches } from "./product-card-swatches";
import { RatingStars } from "./rating-stars";

/** Four columns from lg, three from md, two on phones (ProductGrid's "grid" layout). */
export const PRODUCT_CARD_SIZES = "(min-width: 1536px) 22rem, (min-width: 1024px) 24vw, (min-width: 768px) 32vw, 48vw";

export interface ProductCardProps {
  product: ProductCardDTO;
  /** Zero-based position in its list (the `map` index). Printed as "01" on the picture; omit to hide. */
  index?: number;
  /** next/image `sizes` for the picture; the default fits ProductGrid's four-column grid. */
  sizes?: string;
  /** Preload the picture: only for the one card that is the page's LCP element. */
  preload?: boolean;
  /** Ground of the picture tile. surface (default) on stone pages, stone on surface bands. */
  ground?: "stone" | "surface";
  /** Heading level of the product name; h3 under a section's h2. */
  headingLevel?: "h2" | "h3" | "h4";
  className?: string;
}

/**
 * --card-on drives every hover effect (see ProductCardMedia): 0 at rest, 1 while the card is hovered
 * with a mouse or anything in it has keyboard focus, so focus looks exactly as considered as hover.
 * The ring appears only when the product link itself is focused.
 */
const CARD_CLASSES =
  "group/card @container relative isolate flex flex-col rounded-xs [--card-on:0] hover:[--card-on:1] has-[:focus-visible]:[--card-on:1] has-[[data-card-link]:focus-visible]:outline-2 has-[[data-card-link]:focus-visible]:outline-offset-4 has-[[data-card-link]:focus-visible]:outline-ring";

/**
 * The product card: the cut-out large on its own ground tile, mono index and badges over it, then
 * brand, name, price, rating and colourways. Hovering swaps to the angle view with a slight zoom,
 * draws a blueprint hairline under the picture and slides up the quick action; swatch dots preview
 * their colour. The whole card links to the product; heart and quick action sit above that link.
 */
export function ProductCard({
  product,
  index,
  sizes = PRODUCT_CARD_SIZES,
  preload = false,
  ground = "surface",
  headingLevel: Heading = "h3",
  className,
}: ProductCardProps) {
  const router = useRouter();
  const [hasIntent, setHasIntent] = useState(false);
  const [previewColorKey, setPreviewColorKey] = useState<string | null>(null);
  const href = routes.product(product.slug);
  const isSoldOut = product.stockStatus === "out_of_stock";

  return (
    <article
      className={cn(CARD_CLASSES, className)}
      onPointerEnter={() => setHasIntent(true)}
      onFocusCapture={() => setHasIntent(true)}
    >
      <ProductCardMedia
        product={product}
        sizes={sizes}
        preload={preload}
        ground={ground}
        hasIntent={hasIntent}
        previewColorKey={previewColorKey}
      >
        <CardTopRow product={product} index={index} />
        {isSoldOut ? null : <CardQuickAdd product={product} />}
      </ProductCardMedia>
      <CardCaption product={product} index={index} />

      <div className="mt-3 flex flex-col gap-1 @[16rem]:mt-4 @[16rem]:gap-1.5">
        <div className="flex min-h-5 items-center justify-between gap-3">
          <p className="type-label truncate text-fg-muted">{product.brand.name}</p>
          {product.ratingCount > 0 ? (
            <RatingStars
              value={product.ratingAverage}
              count={product.ratingCount}
              className="hidden shrink-0 @[17rem]:inline-flex"
            />
          ) : null}
        </div>
        <div className="flex flex-col gap-0.5 @[16rem]:flex-row @[16rem]:items-baseline @[16rem]:justify-between @[16rem]:gap-4">
          <Heading className="text-body leading-snug font-medium text-fg">
            <Link
              href={href}
              prefetch
              data-card-link=""
              className="outline-none after:absolute after:inset-0 after:rounded-xs after:content-['']"
            >
              {product.name}
            </Link>
          </Heading>
          <Price
            amount={product.price}
            compareAt={product.compareAtPrice}
            prefix={product.hasPriceRange ? "From" : undefined}
            size="sm"
            className="shrink-0 @[16rem]:justify-end"
          />
        </div>
        {product.colors.length > 1 ? (
          <ProductCardSwatches
            colors={product.colors}
            onPreview={setPreviewColorKey}
            onSelect={() => router.push(href)}
            className="mt-0.5"
          />
        ) : null}
      </div>
    </article>
  );
}
