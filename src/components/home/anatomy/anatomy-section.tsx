import { CountUp } from "@/components/motion/count-up";
import { Container, Section } from "@/components/ui/layout";
import { Price } from "@/components/ui/price";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { SHOWCASE } from "@/config/showcase";
import { POLICIES } from "@/config/store";
import { getBrands, getCategories, getProductBySlug } from "@/server/catalog";
import type { ProductDetailDTO } from "@/types/catalog";

import { loadSection } from "../home-data";
import { SectionIntro } from "../section-intro";
import { loadAnatomyData } from "./anatomy-data";
import { AnatomyStage } from "./anatomy-stage";

const HEADING_ID = "home-craft-title";
const SECTION_ID = "anatomy";

interface Figure {
  value: number;
  suffix?: string;
  label: string;
}

async function loadFigures(): Promise<Figure[]> {
  const [categories, brands] = await Promise.all([
    loadSection("anatomy", getCategories, []),
    loadSection("anatomy", getBrands, []),
  ]);
  const productCount = categories
    .filter((category) => category.parentSlug === null)
    .reduce((sum, category) => sum + category.productCount, 0);
  const makerCount = brands.filter((brand) => brand.productCount > 0).length;

  const figures: Figure[] = [
    { value: productCount, label: "Products, each measured" },
    { value: makerCount, label: "Independent makers" },
    { value: POLICIES.returnWindowDays, suffix: " days", label: "To send anything back" },
    { value: POLICIES.warrantyYears, suffix: " years", label: "Warranty on every product" },
  ];
  // Without the catalogue the first two read 0: leave them out rather than print them.
  return figures.filter((figure) => figure.value > 0);
}

/** The price of the drawn colour (the sale price with what it was) and the way to the product. */
function ClosingLine({ product, colorKey }: { product: ProductDetailDTO; colorKey: string }) {
  const variantId = product.colors.find((color) => color.colorKey === colorKey)?.variantId;
  const variant = product.variants.find((candidate) => candidate.id === variantId);
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-t border-line pt-4">
      <div>
        <p className="type-label text-fg-muted">{product.name}</p>
        <Price amount={variant?.price ?? product.price} compareAt={variant ? variant.compareAtPrice : product.compareAtPrice} size="lg" className="mt-1" />
      </div>
      <TextLink href={`${routes.product(product.slug)}?color=${encodeURIComponent(colorKey)}`} variant="standalone">
        See the {product.name}
      </TextLink>
    </div>
  );
}

interface AnatomySectionProps {
  /** Position of the section on the home page, for its numbered label. */
  index: number;
}

/**
 * Anatomy: the Calder Drift taken apart as the visitor scrolls, drawn as a numbered parts drawing
 * on a stone plate beside its parts list, then the studio's figures (src/config/showcase.ts). The
 * product read is cached and tagged like its neighbours', so the section is part of the
 * prerendered shell. Without the product or any still of it, the figures stand alone.
 */
export async function AnatomySection({ index }: AnatomySectionProps) {
  const [product, figures] = await Promise.all([
    loadSection("anatomy", () => getProductBySlug(SHOWCASE.anatomy.slug), null),
    loadFigures(),
  ]);
  const drawing = product ? loadAnatomyData(product, SHOWCASE.anatomy.colorKey) : null;

  return (
    <Section ground="surface" id={SECTION_ID} aria-labelledby={HEADING_ID}>
      <Container>
        <SectionIntro
          index={index}
          label="Anatomy"
          headingId={HEADING_ID}
          title="Measured first, then lived with."
          intro="Every product is measured in our listening room before it is listed, then lives on our desks for a month. What stays is what you see here."
        />
        {product && drawing ? (
          <AnatomyStage
            {...drawing}
            figureIndex={index}
            figureTitle={`${product.name}, taken apart`}
            stageKey={`home-anatomy:${product.slug}:${drawing.color.key}`}
            aside={<ClosingLine product={product} colorKey={drawing.color.key} />}
            className="mt-14 md:mt-20"
          />
        ) : null}
        {figures.length > 0 ? (
          <dl className="mt-16 grid grid-cols-2 gap-x-gutter gap-y-10 md:mt-24 md:grid-cols-4">
            {figures.map((figure) => (
              <div key={figure.label} className="flex flex-col-reverse gap-2 border-t border-line pt-4">
                <dt className="type-label text-fg-muted">{figure.label}</dt>
                <dd className="text-headline">
                  <CountUp value={figure.value} suffix={figure.suffix} />
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
      </Container>
    </Section>
  );
}
