"use client";

import Image from "next/image";
import type { Ref } from "react";

import { AddToCartButton, StockLabel } from "@/components/commerce";
import { Price } from "@/components/ui/price";
import { SegmentedControl, type SegmentedOption } from "@/components/ui/segmented-control";
import { Swatch } from "@/components/ui/swatch";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { cn } from "@/lib/utils";

import { TURN_COPY } from "./turn-config";
import { STILL } from "./turn-still-classes";
import type { TurnFact, TurnFinish, TurnProduct } from "./turn-types";

const SOLD_OUT_LABEL = "Sold out";
/** AddToCartButton's own default words, repeated in the wipe that crosses it. */
const ADD_LABEL = "Add to cart";

interface TurnBuyPanelProps {
  product: TurnProduct;
  finishes: TurnFinish[];
  finish: TurnFinish;
  onFinish: (key: string) => void;
  /** Facts the resting layout shows in the panel (the last chapter has no view of its own). */
  restingFacts: TurnFact[];
  /** The band of the closing wipe over Add to cart, animated by the stage at the end of the turn. */
  wipeRef: Ref<HTMLSpanElement>;
  className?: string;
}

/**
 * The buy panel, in the frame from the first chapter: the price of the chosen finish, the finish
 * itself (an APG radio group of swatches), its stock when low, Add to cart for that colour's
 * variant and a link to the full product page in the same colour.
 *
 * From lg it is a small sheet at the foot of the text column: the finish's cut-out, name and
 * price beside the swatches, the actions under them. On a phone it is one row along the foot of
 * the frame: swatches, price, Add to cart. One set of elements serves both, reordered by CSS.
 */
export function TurnBuyPanel({ product, finishes, finish, onFinish, restingFacts, wipeRef, className }: TurnBuyPanelProps) {
  const options: SegmentedOption<string>[] = finishes.map((option) => ({
    value: option.key,
    name: option.name,
    label: <Swatch hex={option.hex} isSelected={option.key === finish.key} size="md" />,
  }));
  const isLowStock = finish.stockStatus === "low_stock";

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-3 border-t border-line pt-3",
        "lg:grid lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:items-start lg:gap-x-5 lg:gap-y-5 lg:pt-5",
        className,
      )}
    >
      {finish.heroSrc ? (
        <div className="relative hidden size-16 lg:col-start-1 lg:row-start-1 lg:block">
          <Image src={finish.heroSrc} alt="" fill sizes="64px" quality={75} className="object-contain" />
        </div>
      ) : null}

      <div className="order-2 flex min-w-0 flex-col gap-1 lg:order-none lg:col-start-2 lg:row-start-1 lg:self-center">
        <p className="hidden text-body font-medium text-fg lg:block">{product.name}</p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Price amount={finish.price} compareAt={finish.compareAtPrice} />
          {isLowStock ? <StockLabel status={finish.stockStatus} quantity={finish.stockAvailable} className="max-lg:hidden" /> : null}
        </div>
      </div>

      <SegmentedControl
        legend={TURN_COPY.finishLegend}
        legendClassName="max-lg:sr-only"
        aside={finish.name}
        appearance="swatch"
        options={options}
        value={finish.key}
        onChange={onFinish}
        className="order-1 lg:order-none lg:col-start-3 lg:row-start-1 lg:flex-col lg:items-end lg:gap-y-0.5"
      />

      {restingFacts.length > 0 ? (
        <dl className={cn("hidden basis-full lg:col-span-3", STILL.block)}>
          {restingFacts.map((fact) => (
            <div key={fact.label} className="flex gap-4 border-t border-line py-2.5">
              <dt className="w-[7.5rem] shrink-0 pt-px type-label text-fg-muted lg:w-[8.5rem]">{fact.label}</dt>
              <dd className="min-w-0 text-small text-fg">{fact.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      <div className="order-4 ml-auto flex items-center gap-x-8 lg:order-none lg:col-span-3 lg:ml-0">
        <span className="relative inline-flex">
          <AddToCartButton
            variantId={finish.variantId}
            disabled={!finish.isAvailable}
            label={finish.isAvailable ? undefined : SOLD_OUT_LABEL}
            productName={`${product.name}, ${finish.name}`}
          />
          {/* The closing wipe (played once by the stage): the button inverted, ink with a paper
              edge and label, sweeps across it and off again. Clipped away at rest. */}
          <span
            ref={wipeRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 inline-flex items-center justify-center rounded-button bg-on-accent font-sans text-small font-medium tracking-[-0.005em] whitespace-nowrap text-accent-fill ring-1 ring-accent-fill ring-inset [clip-path:inset(0_100%_0_0)]"
          >
            {ADD_LABEL}
          </span>
        </span>
        <TextLink
          href={`${routes.product(product.slug)}?color=${encodeURIComponent(finish.key)}`}
          variant="standalone"
          className="max-lg:hidden"
        >
          {TURN_COPY.productLink(product.name)}
        </TextLink>
      </div>
    </div>
  );
}
