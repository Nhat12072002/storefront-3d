import { Container, Section } from "@/components/ui/layout";
import { pictureExists } from "@/lib/public-files";
import { getFeaturedCollections, listProducts } from "@/server/catalog";
import type { CollectionDTO, ProductCardDTO } from "@/types/catalog";

import { loadSection } from "../home-data";
import { SectionIntro } from "../section-intro";
import { CollectionLineup, type Lineup, type LineupProduct } from "./collection-lineup";

const HEADING_ID = "home-collections-title";
/** Products standing on each plate. */
const LINEUP_SIZE = 3;
/** Best sellers looked at per collection, to find three with a render. */
const CANDIDATE_COUNT = 12;

function toLineupProduct(product: ProductCardDTO): LineupProduct | null {
  const { image, hoverImage } = product;
  if (!image || !pictureExists(image.url)) return null;
  return {
    slug: product.slug,
    name: product.name,
    price: product.price,
    compareAtPrice: product.compareAtPrice,
    hasPriceRange: product.hasPriceRange,
    imageUrl: image.url,
    turnUrl: hoverImage && pictureExists(hoverImage.url) ? hoverImage.url : null,
  };
}

async function toLineup(collection: CollectionDTO): Promise<Lineup | null> {
  const { items } = await listProducts({
    collection: collection.slug,
    sort: "best-selling",
    pageSize: CANDIDATE_COUNT,
  });
  const products = items
    .map(toLineupProduct)
    .filter((product) => product !== null)
    .slice(0, LINEUP_SIZE);
  return products.length > 0 ? { collection, products } : null;
}

interface CollectionLineupsProps {
  /** Position of the section on the home page, for its numbered label. */
  index: number;
}

/**
 * Collections, drawn from the product renders: each featured collection is a sheet with its best
 * sellers standing on one baseline, and a numbered legend that links to each of them. Used while
 * the collections' editorial covers are not rendered.
 */
export async function CollectionLineups({ index }: CollectionLineupsProps) {
  const collections = await loadSection("collections", getFeaturedCollections, []);
  const lineups = (
    await Promise.all(collections.map((collection) => loadSection("collections", () => toLineup(collection), null)))
  ).filter((lineup) => lineup !== null);
  if (lineups.length === 0) return null;

  return (
    <Section aria-labelledby={HEADING_ID}>
      <Container>
        <SectionIntro
          index={index}
          label="Collections"
          headingId={HEADING_ID}
          title="Equipment chosen to work together."
          intro="Small sets for one way of listening, put together and tried as a whole in the studio."
        />
        <div className="mt-16 flex flex-col gap-24 md:mt-24 md:gap-32 lg:gap-40">
          {lineups.map((lineup, position) => (
            <CollectionLineup
              key={lineup.collection.slug}
              lineup={lineup}
              position={position + 1}
              total={lineups.length}
            />
          ))}
        </div>
      </Container>
    </Section>
  );
}
