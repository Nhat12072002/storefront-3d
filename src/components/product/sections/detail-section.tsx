import { ImageReveal } from "@/components/motion/image-reveal";
import { Container, Grid, Section } from "@/components/ui/layout";
import type { ProductDetailDTO } from "@/types/catalog";

import { CutoutImage } from "../cutout-image";
import { FigureLabel } from "../figure-label";
import { defaultColorImage } from "../lib/gallery";
import { getDefaultVariant } from "../lib/variant-selection";
import { Measurements } from "./measurements";
import { SectionHeading } from "./section-heading";

/**
 * Centre lines of a drawing (long dash, short dash) crossing the detail lens. They sit behind the
 * cut-out, so they show only around the product. Decorative.
 */
function CentreLines() {
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="pointer-events-none absolute -inset-[6%] size-[112%] overflow-visible text-line-strong"
    >
      <path
        d="M 50 0 V 100 M 0 50 H 100"
        stroke="currentColor"
        strokeWidth="1"
        strokeDasharray="10 3 2 3"
        vectorEffect="non-scaling-stroke"
        fill="none"
      />
    </svg>
  );
}

/** The detail view in a round lens, like the magnified detail of a technical drawing. */
function DetailLens({ product, figureIndex }: { product: ProductDetailDTO; figureIndex: number }) {
  const picture = defaultColorImage(product, "detail");
  if (!picture) return null;

  return (
    <figure>
      <FigureLabel index={figureIndex} title="Detail A" aside={getDefaultVariant(product).colorName} />
      <div className="relative mx-auto mt-10 aspect-square w-[86%] md:mt-14">
        <CentreLines />
        <ImageReveal from="top" className="size-full rounded-full border border-line-strong">
          <CutoutImage src={picture.url} alt={picture.alt} sizes="(min-width: 1024px) 40vw, 86vw" />
        </ImageReveal>
      </div>
    </figure>
  );
}

export interface DetailSectionProps {
  product: ProductDetailDTO;
  index: number;
  figureIndex: number;
}

/**
 * The blueprint sheet of the page: the detail picture in a lens on the left, the overall size,
 * weight and materials as drawing notes on the right. Lines and labels draw in paper on blueprint.
 */
export function DetailSection({ product, index, figureIndex }: DetailSectionProps) {
  return (
    <Section ground="blueprint" id="in-detail" aria-labelledby="detail-title">
      <Container>
        <Grid className="gap-y-14">
          <div className="col-span-4 md:col-span-8 lg:col-span-5 lg:col-start-8 lg:row-start-1">
            <SectionHeading
              index={index}
              label="In detail"
              headingId="detail-title"
              title="Materials and measurements"
            />
            <Measurements product={product} className="mt-12 md:mt-16" />
          </div>
          <div className="col-span-4 md:col-span-8 lg:col-span-6 lg:col-start-1 lg:row-start-1">
            <DetailLens product={product} figureIndex={figureIndex} />
          </div>
        </Grid>
      </Container>
    </Section>
  );
}
