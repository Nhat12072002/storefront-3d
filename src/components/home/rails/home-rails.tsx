import { ProductGrid, ProductRail } from "@/components/commerce";
import { Container, Section } from "@/components/ui/layout";
import { listingSearchParams, routes } from "@/config/routes";
import { getBestSellers, getFeaturedProducts } from "@/server/catalog";

import { indexNumber } from "../home-format";
import { loadSection } from "../home-data";
import { SectionIntro } from "../section-intro";

const BEST_SELLER_COUNT = 8;
const FEATURED_COUNT = 6;
const FEATURED_HEADING_ID = "home-featured-title";

interface HomeSectionProps {
  /** Position of the section on the home page, for its numbered label. */
  index: number;
}

/** The most chosen products, as a rail that runs off the right edge. The rail is its own section. */
export async function BestSellersSection({ index }: HomeSectionProps) {
  const products = await loadSection("best sellers", () => getBestSellers(BEST_SELLER_COUNT), []);
  if (products.length === 0) return null;

  return (
    <Section as="div" spacing="compact">
      <ProductRail
        label={`${indexNumber(index)} — Most chosen`}
        title="Best sellers"
        products={products}
        href={`${routes.shop()}${listingSearchParams({ sort: "best-selling" })}`}
        hrefLabel="All best sellers"
      />
    </Section>
  );
}

/** The studio's current picks, in the editorial rhythm of large and small cards. */
export async function FeaturedProductsSection({ index }: HomeSectionProps) {
  const products = await loadSection("featured", () => getFeaturedProducts(FEATURED_COUNT), []);
  if (products.length === 0) return null;

  return (
    <Section aria-labelledby={FEATURED_HEADING_ID}>
      <Container>
        <SectionIntro
          index={index}
          label="On the shelf"
          headingId={FEATURED_HEADING_ID}
          title="What we reach for first."
          intro="The products the studio keeps going back to once the measurements are done."
        />
        <ProductGrid products={products} layout="editorial" headingLevel="h3" className="mt-14 md:mt-20" />
      </Container>
    </Section>
  );
}
