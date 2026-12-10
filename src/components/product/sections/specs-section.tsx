import { Reveal } from "@/components/motion/reveal";
import { Container, Grid, Section } from "@/components/ui/layout";
import { SpecList } from "@/components/ui/spec-list";
import type { ProductDetailDTO } from "@/types/catalog";

import { formatWeight, groupSpecs, type SpecGroup } from "../lib/product-facts";
import { SectionHeading } from "./section-heading";

const SIZE_GROUP_NAME = "Size and weight";

/** The catalog keeps size and weight outside the spec list; the sheet shows them as its last group. */
function sizeGroup(product: ProductDetailDTO): SpecGroup | null {
  const items = [
    ...(product.dimensions ? [{ label: "Dimensions", value: product.dimensions }] : []),
    ...(product.weightGrams ? [{ label: "Weight", value: formatWeight(product.weightGrams) }] : []),
  ];
  return items.length > 0 ? { name: SIZE_GROUP_NAME, items } : null;
}

function SpecGroupBlock({ group }: { group: SpecGroup }) {
  return (
    <Reveal className="grid gap-x-gutter gap-y-2 border-t border-line-strong pt-3 pb-10 md:grid-cols-[minmax(0,1fr)_minmax(0,3fr)] md:pt-0">
      <h3 className="type-label text-fg md:pt-4">{group.name}</h3>
      <SpecList
        items={group.items.map((item) => ({ term: item.label, value: item.value }))}
        className="[&>div:first-child]:border-t-0"
      />
    </Reveal>
  );
}

export interface SpecsSectionProps {
  product: ProductDetailDTO;
  index: number;
}

/** The spec sheet: groups in catalog order, terms in sans, values in mono figures. */
export function SpecsSection({ product, index }: SpecsSectionProps) {
  const size = sizeGroup(product);
  const groups = size ? [...groupSpecs(product.specs), size] : groupSpecs(product.specs);
  if (groups.length === 0) return null;

  return (
    <Section id="specifications" aria-labelledby="specs-title">
      <Container>
        <Grid className="gap-y-14">
          <div className="col-span-4 md:col-span-8 lg:col-span-4">
            <SectionHeading index={index} label="Specifications" headingId="specs-title" title="Technical details" />
          </div>
          <div className="col-span-4 md:col-span-8 lg:col-span-7 lg:col-start-6 lg:pt-2">
            {groups.map((group) => (
              <SpecGroupBlock key={group.name} group={group} />
            ))}
          </div>
        </Grid>
      </Container>
    </Section>
  );
}
