import Image from "next/image";
import Link from "next/link";

import { DrawLine } from "@/components/motion/draw-line";
import { ImageReveal } from "@/components/motion/image-reveal";
import { Reveal } from "@/components/motion/reveal";
import { Grid } from "@/components/ui/layout";
import { Price } from "@/components/ui/price";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { cn } from "@/lib/utils";
import type { Money } from "@/lib/money";
import type { CollectionDTO } from "@/types/catalog";

import { indexNumber, productCountLabel } from "../home-format";

/** Milliseconds the legend waits for the plate's wipe to get under way. */
const TEXT_DELAY_MS = 240;
/** Milliseconds between the products lifting off the line on hover. */
const LIFT_STAGGER_MS = 60;

/**
 * The quarter turn: on a fine-pointer hover over the plate, or while a link of its row has keyboard
 * focus, each product cross-fades from its hero cut-out to its angle still, the outgoing picture
 * narrowing as if seen edge-on, one product after another. The angle still is not shown at all in
 * the resting layout (motion-still), and the hero cut-out is pinned there, so nothing turns.
 */
const TURN_FROM_CLASSES = cn(
  "transition-[opacity,scale] duration-slow ease-in-out",
  "pointer-fine:group-hover/plate:scale-x-[0.94] pointer-fine:group-hover/plate:opacity-0",
  "group-has-focus-visible/lineup:scale-x-[0.94] group-has-focus-visible/lineup:opacity-0",
  "motion-still:scale-x-100! motion-still:opacity-100!",
);
const TURN_TO_CLASSES = cn(
  "scale-x-[0.94] opacity-0 transition-[opacity,scale] duration-slow ease-in-out motion-still:hidden",
  "pointer-fine:group-hover/plate:scale-x-100 pointer-fine:group-hover/plate:opacity-100",
  "group-has-focus-visible/lineup:scale-x-100 group-has-focus-visible/lineup:opacity-100",
);
const PLATE_IMAGE_SIZES = "(min-width: 1536px) 400px, (min-width: 1024px) 20vw, 30vw";

/** Width of each product's square on the plate, by how many products stand on it. */
const SLOT_WIDTH: Record<number, string> = {
  1: "w-[56%]",
  2: "w-[42%]",
  3: "w-[30%]",
};

export interface LineupProduct {
  slug: string;
  name: string;
  price: Money;
  compareAtPrice: Money | null;
  hasPriceRange: boolean;
  /** A cut-out render that exists under public/. */
  imageUrl: string;
  /** The angle still (the card's second picture) the product turns to on hover, when it exists. */
  turnUrl: string | null;
}

export interface Lineup {
  collection: CollectionDTO;
  /** One to three products, best sellers first. */
  products: LineupProduct[];
}

interface CollectionLineupProps {
  lineup: Lineup;
  /** 1-based position among the collections; odd rows put the plate left, even rows right. */
  position: number;
  total: number;
}

/**
 * The plate: the collection's products standing on one blueprint baseline like the figures of a
 * drawing sheet, numbered underneath. It is a link to the collection, hidden from the tab order:
 * the legend beside it carries the real links.
 */
function Plate({ lineup, position, total, isLeft }: CollectionLineupProps & { isLeft: boolean }) {
  const { collection, products } = lineup;
  const slotWidth = SLOT_WIDTH[products.length] ?? SLOT_WIDTH[3];

  return (
    <ImageReveal
      from={isLeft ? "left" : "right"}
      className={cn("col-span-4 md:col-span-8", isLeft ? "lg:col-span-8" : "lg:col-span-8 lg:col-start-5 lg:row-start-1")}
    >
      <Link
        href={routes.collection(collection.slug)}
        tabIndex={-1}
        aria-hidden="true"
        className="group/plate relative flex flex-col ground-surface px-[5%] pt-[15%] pb-[6%] md:pt-[11%]"
      >
        <span className="absolute top-[5%] left-[5%] type-label text-fg-muted">
          Sheet {indexNumber(position)} / {indexNumber(total)}
        </span>
        <span className="absolute top-[5%] right-[5%] type-label text-fg-muted">{collection.name}</span>
        <div className="relative flex items-end justify-center gap-[3%]">
          {products.map((product, index) => {
            const stagger = { transitionDelay: `${index * LIFT_STAGGER_MS}ms` };
            return (
              <div
                key={product.slug}
                className={cn(
                  "relative aspect-square transition-transform duration-slow ease-out",
                  "group-hover/plate:-translate-y-[3%] group-has-focus-visible/lineup:-translate-y-[3%]",
                  slotWidth,
                )}
                style={stagger}
              >
                <Image
                  src={product.imageUrl}
                  alt=""
                  fill
                  sizes={PLATE_IMAGE_SIZES}
                  className={cn("object-contain", product.turnUrl && TURN_FROM_CLASSES)}
                  style={stagger}
                />
                {product.turnUrl ? (
                  <Image
                    src={product.turnUrl}
                    alt=""
                    fill
                    sizes={PLATE_IMAGE_SIZES}
                    className={cn("object-contain", TURN_TO_CLASSES)}
                    style={stagger}
                  />
                ) : null}
              </div>
            );
          })}
          {/* The renders leave 8% of their square under the product: the line sits where they stand. */}
          <DrawLine orientation="horizontal" className="absolute inset-x-0 bottom-[8%]" />
        </div>
        <div className="mt-3 flex justify-center gap-[3%] md:mt-5">
          {products.map((product, index) => (
            <span key={product.slug} className={cn("text-center type-figure text-label text-fg-muted", slotWidth)}>
              {indexNumber(index + 1)}
            </span>
          ))}
        </div>
      </Link>
    </ImageReveal>
  );
}

/** The legend: the collection, then the products on the plate by their numbers, each a link. */
function Legend({ lineup, position, isLeft }: CollectionLineupProps & { isLeft: boolean }) {
  const { collection, products } = lineup;

  return (
    <Reveal
      delay={TEXT_DELAY_MS}
      className={cn(
        "col-span-4 md:col-span-6 lg:col-span-3 lg:row-start-1",
        isLeft ? "lg:col-start-10" : "lg:col-start-1",
      )}
    >
      <p className="flex items-center gap-3 type-label text-fg-muted">
        <span className="type-figure text-fg">{indexNumber(position)}</span>
        <span aria-hidden="true" className="h-px w-6 bg-current" />
        <span className="type-figure">{productCountLabel(collection.productCount)}</span>
      </p>
      <h3 className="mt-5 text-title">{collection.name}</h3>
      <p className="mt-4 max-w-[36ch] text-small text-fg-muted">{collection.description}</p>
      <ol className="mt-8 border-t border-line">
        {products.map((product, index) => (
          <li key={product.slug} className="border-b border-line">
            <Link
              href={routes.product(product.slug)}
              className="group/row flex min-h-11 items-baseline gap-4 py-3 text-small"
            >
              <span className="type-figure text-label text-fg-muted">{indexNumber(index + 1)}</span>
              <span className="flex-1 transition-colors duration-fast group-hover/row:text-accent">{product.name}</span>
              <Price
                amount={product.price}
                compareAt={product.compareAtPrice}
                prefix={product.hasPriceRange ? "From" : undefined}
                size="sm"
              />
            </Link>
          </li>
        ))}
      </ol>
      <TextLink href={routes.collection(collection.slug)} variant="standalone" className="mt-6">
        Shop {collection.name}
      </TextLink>
    </Reveal>
  );
}

/**
 * One featured collection as a drawing sheet and its legend, the two alternating sides from row
 * to row so the legends zigzag down the page.
 */
export function CollectionLineup(props: CollectionLineupProps) {
  const isLeft = props.position % 2 === 1;
  return (
    <Grid className="group/lineup items-end gap-y-8">
      <Plate {...props} isLeft={isLeft} />
      <Legend {...props} isLeft={isLeft} />
    </Grid>
  );
}
