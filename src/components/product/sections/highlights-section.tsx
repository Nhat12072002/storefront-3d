import { ImageReveal } from "@/components/motion/image-reveal";
import { Reveal, REVEAL_STAGGER_MS } from "@/components/motion/reveal";
import { Container, Grid, Section } from "@/components/ui/layout";
import type { ProductDetailDTO } from "@/types/catalog";

import { CropMarks } from "../crop-marks";
import { CutoutImage } from "../cutout-image";
import { FigureLabel } from "../figure-label";
import { defaultColorImage } from "../lib/gallery";
import { getDefaultVariant } from "../lib/variant-selection";
import { SectionHeading } from "./section-heading";

const INDEX_DIGITS = 2;
const COUNT_WORDS = ["One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"] as const;

/** "Six things to know"; digits past nine. */
function highlightsTitle(count: number): string {
  const word = COUNT_WORDS[count - 1] ?? String(count);
  return `${word} ${count === 1 ? "thing" : "things"} to know`;
}

export interface HighlightsSectionProps {
  product: ProductDetailDTO;
  index: number;
  figureIndex: number;
}

/** The highlights as a numbered list beside the profile view, on a surface band. */
export function HighlightsSection({ product, index, figureIndex }: HighlightsSectionProps) {
  const picture = defaultColorImage(product, "side");

  return (
    <Section ground="surface" id="highlights" aria-labelledby="highlights-title">
      <Container>
        <Grid className="gap-y-16">
          <div className="col-span-4 md:col-span-8 lg:col-span-6 lg:col-start-7 lg:row-start-1">
            <SectionHeading
              index={index}
              label="Highlights"
              headingId="highlights-title"
              title={highlightsTitle(product.highlights.length)}
            />
            <ol className="mt-12 border-b border-line md:mt-16">
              {product.highlights.map((highlight, position) => (
                <Reveal
                  as="li"
                  key={highlight}
                  delay={position * REVEAL_STAGGER_MS}
                  className="grid grid-cols-[3rem_minmax(0,1fr)] items-baseline gap-4 border-t border-line py-5 md:grid-cols-[4rem_minmax(0,1fr)] md:py-6"
                >
                  <span className="type-figure text-small text-accent">
                    {String(position + 1).padStart(INDEX_DIGITS, "0")}
                  </span>
                  <span className="text-title-sm font-light">{highlight}</span>
                </Reveal>
              ))}
            </ol>
          </div>
          {picture ? (
            <figure className="col-span-4 md:col-span-8 lg:col-span-6 lg:col-start-1 lg:row-start-1 lg:self-center">
              <FigureLabel index={figureIndex} title={`${picture.label} view`} aside={getDefaultVariant(product).colorName} />
              <ImageReveal from="left" className="mt-4 aspect-square">
                <CropMarks />
                <CutoutImage src={picture.url} alt={picture.alt} sizes="(min-width: 1024px) 46vw, 100vw" className="p-[6%]" />
              </ImageReveal>
            </figure>
          ) : null}
        </Grid>
      </Container>
    </Section>
  );
}
