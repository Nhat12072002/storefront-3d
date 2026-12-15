"use client";

import { useId, useRef } from "react";

import { Reveal, REVEAL_STAGGER_MS } from "@/components/motion/reveal";
import { Container } from "@/components/ui/layout";
import { cn, cssVars } from "@/lib/utils";
import type { ProductCardDTO } from "@/types/catalog";

import { ProductCard } from "./product-card";
import { RailControls, RailHeading, RailProgress } from "./product-rail-parts";
import { useDragScroll, useRailState } from "./use-rail";

/** Phones see one card and the edge of the next; tablets two and a half; desktops four. */
const SLIDE_CLASSES =
  "w-[78%] shrink-0 snap-start sm:w-[calc((100%_-_var(--spacing-gutter))/2.2)] md:w-[calc((100%_-_2*var(--spacing-gutter))/2.6)] lg:w-[calc((100%_-_3*var(--spacing-gutter))/4)]";
const SLIDE_SIZES = "(min-width: 1536px) 22rem, (min-width: 1024px) 24vw, (min-width: 768px) 36vw, 78vw";
/** The most slides a view shows (four, from lg): a rail with more scrolls at every width. */
const MOST_IN_VIEW = 4;
/** Reveal stagger restarts after the cards of the first view. */
const REVEALED_TOGETHER = 4;

/**
 * Inline padding that lines the first card up with the page container (max 96rem plus margins) while
 * the track itself runs to both edges of the viewport, so cards peek into the margins.
 */
const TRACK_INSET = "calc((100% - min(100%, var(--container-page))) / 2 + var(--spacing-margin))";
/** The track fades into the ground over the margin it peeks into, never more than 8rem. */
const FADE_WIDTH = "min(var(--rail-inset), 8rem)";

export interface ProductRailProps {
  /** Heading of the rail (an h2): name the products ("New arrivals"). */
  title: string;
  /** Short mono line above the title ("02 — New"). */
  label?: string;
  products: ProductCardDTO[];
  /** "View all" destination (routes.*). */
  href?: string;
  hrefLabel?: string;
  /** Ground of the card tiles: surface on stone sections (default), stone on surface sections. */
  ground?: "stone" | "surface";
  className?: string;
}

/**
 * A horizontal row of ProductCards: scroll-snap, mouse drag, arrow buttons that stop at the ends, a
 * mono counter ("04 / 12") and a hairline that shows where the view is. The track fades into the
 * ground at an edge only while there is more to scroll that way.
 *
 * Place it directly in a full-width Section (not inside a Container): it aligns its heading and first
 * card with the page grid itself, so the track can run to the edges of the viewport.
 */
export function ProductRail({ title, label, products, href, hrefLabel = "View all", ground, className }: ProductRailProps) {
  const headingId = useId();
  const rootRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLUListElement>(null);
  const state = useRailState(trackRef, rootRef, products.length, MOST_IN_VIEW);
  useDragScroll(trackRef);

  if (products.length === 0) return null;

  return (
    <section
      ref={rootRef}
      aria-labelledby={headingId}
      className={cn("flex flex-col", className)}
      style={cssVars({ "--rail-inset": TRACK_INSET, "--rail-thumb": 0, "--rail-progress": 0 })}
    >
      <Container>
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between md:gap-gutter">
          <RailHeading id={headingId} title={title} label={label} />
          <RailControls state={state} total={products.length} trackRef={trackRef} href={href} hrefLabel={hrefLabel} />
        </div>
      </Container>
      <ul
        ref={trackRef}
        aria-labelledby={headingId}
        className="relative mt-8 flex snap-x snap-mandatory gap-gutter overflow-x-auto overscroll-x-contain px-(--rail-inset) pb-2 [scrollbar-width:none] [scroll-padding-inline:var(--rail-inset)] data-dragging:cursor-grabbing data-dragging:snap-none data-dragging:select-none md:mt-12 [&::-webkit-scrollbar]:hidden"
        style={{
          maskImage: `linear-gradient(to right, transparent, black ${state.canGoBack ? FADE_WIDTH : "0px"}, black calc(100% - ${state.canGoForward ? FADE_WIDTH : "0px"}), transparent)`,
        }}
      >
        {products.map((product, index) => (
          <Reveal as="li" key={product.id} delay={(index % REVEALED_TOGETHER) * REVEAL_STAGGER_MS} className={SLIDE_CLASSES}>
            <ProductCard product={product} index={index} sizes={SLIDE_SIZES} ground={ground} />
          </Reveal>
        ))}
      </ul>
      {state.isScrollable ? (
        <Container className="mt-6 md:mt-8">
          <RailProgress />
        </Container>
      ) : null}
    </section>
  );
}
