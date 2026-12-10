import { CountUp } from "@/components/motion/count-up";
import { DimensionLine } from "@/components/ui/dimension-line";
import { cn } from "@/lib/utils";
import type { ProductDetailDTO } from "@/types/catalog";

import { materialParts, parseDimensionTriple, weightFigure } from "../lib/product-facts";

/** Milliseconds between the three scale lines as they draw. */
const LINE_STAGGER_MS = 220;
const PERCENT = 100;

const ROW = "border-t border-line py-6 md:py-8";
const TERM = "type-label text-fg-muted";

/**
 * The three overall measures drawn to scale against each other. The catalog lists them in a
 * different axis order per family, so they are labelled with their figures only: the shape of the
 * envelope, not a claim about which edge is the height.
 */
function ScaleLines({ dimensions }: { dimensions: string }) {
  const triple = parseDimensionTriple(dimensions);
  if (!triple) return null;
  const longest = Math.max(...triple.values);

  return (
    <dd aria-hidden="true" className="mt-6 flex flex-col gap-3">
      {triple.values.map((value, position) => (
        <div key={position} style={{ width: `${(value / longest) * PERCENT}%` }}>
          <DimensionLine label={`${value} ${triple.unit}`} tone="accent" delay={position * LINE_STAGGER_MS} />
        </div>
      ))}
    </dd>
  );
}

function WeightRow({ grams }: { grams: number }) {
  const weight = weightFigure(grams);
  return (
    <div className={ROW}>
      <dt className={TERM}>Weight</dt>
      <dd className="mt-3 text-headline">
        <CountUp value={weight.value} decimals={weight.decimals} suffix={` ${weight.unit}`} />
      </dd>
    </div>
  );
}

/** A legend entry: the dot and leader of an annotation, then a label that may wrap. */
function LegendItem({ children }: { children: string }) {
  return (
    <li className="flex items-start gap-3 py-2">
      <span aria-hidden="true" className="mt-[0.55em] flex shrink-0 items-center">
        <span className="relative size-2.5 rounded-full border border-accent-line bg-ground">
          <span className="absolute inset-0.5 rounded-full bg-accent-line" />
        </span>
        <span className="h-px w-6 bg-accent-line md:w-10" />
      </span>
      <span className="text-small text-fg">{children}</span>
    </li>
  );
}

export interface MeasurementsProps {
  product: ProductDetailDTO;
  className?: string;
}

/** Overall size, weight and materials of a product, as the notes column of a drawing sheet. */
export function Measurements({ product, className }: MeasurementsProps) {
  const materials = materialParts(product.materials);

  return (
    <dl className={cn("border-b border-line", className)}>
      {product.dimensions ? (
        <div className={ROW}>
          <dt className={TERM}>Overall size</dt>
          <dd className="mt-3 type-figure text-title-sm text-fg">{product.dimensions}</dd>
          <ScaleLines dimensions={product.dimensions} />
        </div>
      ) : null}
      {product.weightGrams ? <WeightRow grams={product.weightGrams} /> : null}
      {materials.length > 0 ? (
        <div className={ROW}>
          <dt className={TERM}>Materials</dt>
          <dd className="mt-3">
            <ul>
              {materials.map((part) => (
                <LegendItem key={part}>{part}</LegendItem>
              ))}
            </ul>
          </dd>
        </div>
      ) : null}
    </dl>
  );
}
