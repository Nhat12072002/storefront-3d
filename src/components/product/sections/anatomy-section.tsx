import { loadAnatomyData } from "@/components/home/anatomy/anatomy-data";
import { AnatomyStage } from "@/components/home/anatomy/anatomy-stage";
import { Container, Section } from "@/components/ui/layout";
import type { ProductDetailDTO } from "@/types/catalog";

import { SectionHeading } from "./section-heading";

export interface AnatomySectionProps {
  product: ProductDetailDTO;
  index: number;
  figureIndex: number;
}

/**
 * The product taken apart as the visitor scrolls, drawn as a numbered parts drawing beside its
 * parts list: the home page's Anatomy drawing, in the product's default colour (the colour its
 * stills are rendered in). Only over-ear products come apart; the page numbers the section with
 * isAnatomyProduct, and without a still of the product it renders nothing.
 */
export function AnatomySection({ product, index, figureIndex }: AnatomySectionProps) {
  const drawing = loadAnatomyData(product);
  if (!drawing) return null;

  return (
    <Section ground="surface" id="anatomy" aria-labelledby="anatomy-title">
      <Container>
        <SectionHeading
          index={index}
          label="Anatomy"
          headingId="anatomy-title"
          title={`${product.name}, taken apart.`}
          intro="Scroll to take it apart. Each note comes from its spec sheet."
        />
        <AnatomyStage
          {...drawing}
          figureIndex={figureIndex}
          figureTitle="Exploded view"
          stageKey={`product-anatomy:${product.slug}:${drawing.color.key}`}
          className="mt-14 md:mt-20"
        />
      </Container>
    </Section>
  );
}
