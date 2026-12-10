import { Container, Section } from "@/components/ui/layout";
import { STORE } from "@/config/store";
import { pictureExists, publicFileExists } from "@/lib/public-files";
import { getBrands, getCategories, listProducts } from "@/server/catalog";
import type { CategoryDTO } from "@/types/catalog";

import { loadSection } from "../home-data";
import { countInWords } from "../home-format";
import { taxonomyPicture } from "../home-images";
import { SectionIntro } from "../section-intro";
import { CategoryIndexList, type CategoryIndexItem } from "./category-index-list";

const HEADING_ID = "home-range-title";

async function toIndexItem(category: CategoryDTO): Promise<CategoryIndexItem> {
  const base = { slug: category.slug, name: category.name, productCount: category.productCount };
  const picture = taxonomyPicture("category", category.slug);
  if (picture && publicFileExists(picture.src)) {
    return { ...base, picture: { src: picture.src, width: picture.width, height: picture.height } };
  }
  // The editorial picture is not rendered yet: show the category's best seller instead.
  const { items } = await listProducts({ category: category.slug, sort: "best-selling", pageSize: 1 });
  const cutout = [items[0]?.hoverImage, items[0]?.image].find((image) => image && pictureExists(image.url));
  return {
    ...base,
    picture: cutout ? { src: cutout.url, width: cutout.width, height: cutout.height, isCutout: true } : null,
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

  const items = await Promise.all(topLevel.map(toIndexItem));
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
        <CategoryIndexList items={items} className="mt-14 md:mt-24" />
      </Container>
    </Section>
  );
}
