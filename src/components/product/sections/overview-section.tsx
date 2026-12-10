import { ImageReveal } from "@/components/motion/image-reveal";
import { Container, Grid, Section } from "@/components/ui/layout";
import type { ProductDetailDTO } from "@/types/catalog";

import { CutoutImage } from "../cutout-image";
import { FigureLabel } from "../figure-label";
import { defaultColorImage } from "../lib/gallery";
import { descriptionParagraphs } from "../lib/product-facts";
import { getDefaultVariant } from "../lib/variant-selection";
import { SectionHeading } from "./section-heading";

export interface OverviewSectionProps {
  product: ProductDetailDTO;
  /** Section number on the page. */
  index: number;
  /** Figure number of the picture. */
  figureIndex: number;
}

/**
 * The description as an editorial spread: heading and text on the left, the three-quarter view of
 * the default colour large on a surface tile on the right.
 */
export function OverviewSection({ product, index, figureIndex }: OverviewSectionProps) {
  const [lead, ...paragraphs] = descriptionParagraphs(product.description);
  const picture = defaultColorImage(product, "angle");

  return (
    <Section id="overview" aria-labelledby="overview-title">
      <Container>
        <Grid className="gap-y-16 lg:items-start">
          <div className="col-span-4 md:col-span-8 lg:col-span-5 lg:pt-6">
            <SectionHeading index={index} label="Overview" headingId="overview-title" title={`About the ${product.name}`} />
            {lead ? <p className="mt-10 max-w-[38ch] text-lead text-fg md:mt-12">{lead}</p> : null}
            {paragraphs.map((paragraph) => (
              <p key={paragraph.slice(0, 32)} className="mt-6 max-w-[56ch] text-body text-fg-muted">
                {paragraph}
              </p>
            ))}
          </div>
          {picture ? (
            <figure className="col-span-4 md:col-span-8 lg:col-span-6 lg:col-start-7">
              <FigureLabel
                index={figureIndex}
                title={`${picture.label} view`}
                aside={getDefaultVariant(product).colorName}
              />
              <ImageReveal className="ground-surface mt-4 aspect-[4/5] rounded-xs md:aspect-[5/4] lg:aspect-[4/5]">
                <CutoutImage
                  src={picture.url}
                  alt={picture.alt}
                  sizes="(min-width: 1024px) 46vw, 100vw"
                  className="p-[7%]"
                />
              </ImageReveal>
            </figure>
          ) : null}
        </Grid>
      </Container>
    </Section>
  );
}
