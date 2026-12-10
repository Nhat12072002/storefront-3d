import { Accordion } from "@/components/ui/accordion";
import { Container, Grid, Section } from "@/components/ui/layout";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import type { ProductDetailDTO } from "@/types/catalog";

import { SectionHeading } from "./section-heading";

export interface FaqSectionProps {
  product: ProductDetailDTO;
  index: number;
}

/** Product questions on the page's one ink band; one answer open at a time. */
export function FaqSection({ product, index }: FaqSectionProps) {
  if (product.faqs.length === 0) return null;
  const items = product.faqs.map((faq, position) => ({
    id: `question-${position + 1}`,
    title: faq.question,
    content: <p>{faq.answer}</p>,
  }));

  return (
    <Section ground="ink" id="questions" aria-labelledby="faq-title">
      <Container>
        <Grid className="gap-y-14">
          <div className="col-span-4 md:col-span-8 lg:col-span-4">
            <SectionHeading
              index={index}
              label="Questions"
              headingId="faq-title"
              title={`Questions about the ${product.name}`}
            />
            <p className="mt-8 max-w-[34ch] text-body text-fg-muted">
              Not answered here? <TextLink href={routes.contact()}>Send us your question</TextLink>.
            </p>
          </div>
          <div className="col-span-4 md:col-span-8 lg:col-span-7 lg:col-start-6">
            <Accordion items={items} name="product-questions" isNumbered headingLevel={3} />
          </div>
        </Grid>
      </Container>
    </Section>
  );
}
