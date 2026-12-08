import { Container, Section } from "@/components/ui/layout";
import { STORE } from "@/config/store";
import { getBrands, getCategories } from "@/server/catalog";
import type { CategoryDTO } from "@/types/catalog";

import { loadSection } from "../home-data";
import { countInWords } from "../home-format";
import { taxonomyPicture } from "../home-images";
import { SectionIntro } from "../section-intro";
import { CategoryIndexList, type CategoryIndexItem } from "./category-index-list";

const HEADING_ID = "home-range-title";

function toIndexItem(category: CategoryDTO): CategoryIndexItem {
  const picture = taxonomyPicture("category", category.slug);
  return {
    slug: category.slug,
    name: category.name,
    productCount: category.productCount,
    picture: picture ? { src: picture.src, width: picture.width, height: picture.height } : null,
  };
}

/**
 * 01 — Range. The five categories as the parts list of a drawing: a large numbered index on the
 * left, and on wide screens the picture of the row under the pointer on the right, joined to its
 * row by a blueprint leader.
 */
export async function CategoryIndex() {
  const [categories, brands] = await Promise.all([
    loadSection("range", getCategories, []),
    loadSection("range", getBrands, []),
  ]);
  const topLevel = categories.filter((category) => category.parentSlug === null && category.productCount > 0);
  if (topLevel.length === 0) return null;

  const productTotal = topLevel.reduce((sum, category) => sum + category.productCount, 0);
  const makers = brands.filter((brand) => brand.productCount > 0).length;

  return (
    <Section aria-labelledby={HEADING_ID}>
      <Container>
        <SectionIntro
          index={1}
          label="Range"
          headingId={HEADING_ID}
          title={`Headphones to turntables, in ${countInWords(topLevel.length)} categories.`}
          intro={`${productTotal} products from ${countInWords(makers)} independent makers, chosen and tested in our listening room in ${STORE.studio.city}.`}
        />
        <CategoryIndexList items={topLevel.map(toIndexItem)} className="mt-14 md:mt-24" />
      </Container>
    </Section>
  );
}
