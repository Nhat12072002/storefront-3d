import { Reveal, REVEAL_STAGGER_MS } from "@/components/motion/reveal";
import { cn } from "@/lib/utils";
import type { ProductCardDTO } from "@/types/catalog";

import { ProductCard, PRODUCT_CARD_SIZES } from "./product-card";

export type ProductGridLayout = "grid" | "editorial";

/** Cards per row on desktop in the plain grid: the reveal stagger restarts on every row. */
const GRID_COLUMNS_LG = 4;

/**
 * Editorial rhythm on the 12-column grid, repeating every ten cards: a large card with a smaller
 * one set against its foot, a row of three, then the same pair mirrored and another row of three.
 */
const EDITORIAL_PLACEMENTS_LG = [
  "lg:col-span-7",
  "lg:col-span-4 lg:col-start-9 lg:self-end",
  "lg:col-span-4",
  "lg:col-span-4",
  "lg:col-span-4",
  "lg:col-span-4 lg:self-end",
  "lg:col-span-7 lg:col-start-6",
  "lg:col-span-4",
  "lg:col-span-4",
  "lg:col-span-4",
] as const;
const LARGE_PLACEMENTS_LG = new Set([0, 6]);
/** Below lg the editorial grid has two columns: every fifth card spans both. */
const EDITORIAL_WIDE_EVERY = 5;

export interface ProductGridProps {
  products: ProductCardDTO[];
  /** grid: even rows (listings). editorial: large and small cards in a set rhythm (collections, home). */
  layout?: ProductGridLayout;
  /** Preload the first card's picture: only when the grid holds the page's LCP image. */
  isFirstImagePreloaded?: boolean;
  /** Ground of the card tiles: surface on stone sections (default), stone on surface sections. */
  ground?: "stone" | "surface";
  headingLevel?: "h2" | "h3" | "h4";
  /** Accessible name of the list, when the heading above it does not already name it. */
  label?: string;
  className?: string;
}

interface Placement {
  className: string;
  sizes: string;
  delay: number;
}

function gridPlacement(index: number): Placement {
  return { className: "", sizes: PRODUCT_CARD_SIZES, delay: (index % GRID_COLUMNS_LG) * REVEAL_STAGGER_MS };
}

function editorialPlacement(index: number): Placement {
  const position = index % EDITORIAL_PLACEMENTS_LG.length;
  const isWideSmall = index % EDITORIAL_WIDE_EVERY === 0;
  const isLargeLg = LARGE_PLACEMENTS_LG.has(position);
  return {
    className: cn(isWideSmall && "col-span-2", EDITORIAL_PLACEMENTS_LG[position]),
    sizes: `(min-width: 1024px) ${isLargeLg ? "56vw" : "32vw"}, ${isWideSmall ? "100vw" : "50vw"}`,
    delay: (position % 2) * REVEAL_STAGGER_MS,
  };
}

const LAYOUT_CLASSES: Record<ProductGridLayout, string> = {
  grid: "grid grid-cols-2 gap-x-gutter gap-y-10 md:grid-cols-3 md:gap-y-14 lg:grid-cols-4 lg:gap-y-16",
  editorial: "grid grid-cols-2 gap-x-gutter gap-y-12 md:gap-y-16 lg:grid-cols-12 lg:gap-y-24",
};

/**
 * ProductCards in a list. Each card rises into place the first time it scrolls into view, staggered
 * along its row. Renders nothing for an empty list: show an EmptyState in its place.
 */
export function ProductGrid({
  products,
  layout = "grid",
  isFirstImagePreloaded = false,
  ground,
  headingLevel,
  label,
  className,
}: ProductGridProps) {
  if (products.length === 0) return null;
  const place = layout === "editorial" ? editorialPlacement : gridPlacement;

  return (
    <ul aria-label={label} className={cn(LAYOUT_CLASSES[layout], className)}>
      {products.map((product, index) => {
        const placement = place(index);
        return (
          <Reveal as="li" key={product.id} delay={placement.delay} className={placement.className}>
            <ProductCard
              product={product}
              index={index}
              sizes={placement.sizes}
              preload={isFirstImagePreloaded && index === 0}
              ground={ground}
              headingLevel={headingLevel}
            />
          </Reveal>
        );
      })}
    </ul>
  );
}
