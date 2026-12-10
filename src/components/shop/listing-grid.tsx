import { ProductCard } from "@/components/commerce";
import { cn } from "@/lib/utils";
import type { ProductCardDTO } from "@/types/catalog";

import { layoutListing } from "./listing-layout";

/** A card in the three-across grid (two across on phones). */
const CARD_SIZES = "(min-width: 1536px) 450px, (min-width: 1024px) 30vw, 46vw";
/** The large card of a feature: two columns and two rows on desktop, full width on phones. */
const FEATURE_SIZES = "(min-width: 1536px) 920px, (min-width: 1024px) 62vw, 92vw";
/** Companions stack beside the feature, one per row. */
const COMPANION_ROWS = ["lg:row-start-1", "lg:row-start-2"] as const;

interface ListingGridProps {
  products: readonly ProductCardDTO[];
  /** Position of the first product across pages, so the printed numbers run on from page to page. */
  offset: number;
}

/**
 * The results of a listing in its editorial rhythm (see listing-layout): rows of cards, broken
 * every so often by one product drawn large with two companions stacked beside it, the large one
 * changing sides from feature to feature.
 */
export function ListingGrid({ products, offset }: ListingGridProps) {
  const segments = layoutListing(products, { hasPicture: false });

  return (
    <div className="flex flex-col gap-y-14 md:gap-y-20">
      {segments.map((segment) => {
        if (segment.kind === "grid") {
          return (
            <ul key={segment.key} className="grid grid-cols-2 gap-x-gutter gap-y-12 md:gap-y-16 lg:grid-cols-3">
              {segment.items.map(({ item, index }) => (
                <li key={item.id}>
                  <ProductCard product={item} index={offset + index} sizes={CARD_SIZES} headingLevel="h2" />
                </li>
              ))}
            </ul>
          );
        }
        if (segment.kind === "feature") {
          const isEnd = segment.side === "end";
          const entries = [segment.feature, ...segment.companions];
          // Read row by row, the numbers must rise: with the large card on the right, the middle
          // product of the block is drawn large and the other two stack on the left.
          const largePosition = isEnd && entries.length > 1 ? 1 : 0;
          return (
            <ul key={segment.key} className="grid grid-cols-2 gap-x-gutter gap-y-12 md:gap-y-16 lg:grid-cols-3">
              {entries.map(({ item, index }, position) => {
                if (position === largePosition) {
                  return (
                    <li
                      key={item.id}
                      className={cn(
                        "order-first col-span-2 lg:order-none lg:row-span-2 lg:row-start-1",
                        isEnd ? "lg:col-start-2" : "lg:col-start-1",
                      )}
                    >
                      <ProductCard product={item} index={offset + index} sizes={FEATURE_SIZES} headingLevel="h2" />
                    </li>
                  );
                }
                const row = COMPANION_ROWS[position < largePosition ? position : position - 1];
                return (
                  <li key={item.id} className={cn(isEnd ? "lg:col-start-1" : "lg:col-start-3", row)}>
                    <ProductCard product={item} index={offset + index} sizes={CARD_SIZES} headingLevel="h2" />
                  </li>
                );
              })}
            </ul>
          );
        }
        // Picture bands need the editorial covers, which are not rendered yet.
        return null;
      })}
    </div>
  );
}
