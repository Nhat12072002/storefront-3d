import { Container, Section } from "@/components/ui/layout";
import { getFeaturedCollections, getProductCardsBySlugs } from "@/server/catalog";
import type { CollectionDTO } from "@/types/catalog";

import { loadSection } from "../home-data";
import { taxonomyPicture, type HomePicture } from "../home-images";
import { SectionIntro } from "../section-intro";
import { CollectionFeature } from "./collection-feature";
import { CollectionInkBand } from "./collection-ink-band";

const HEADING_ID = "home-collections-title";

export interface CollectionWithPicture {
  collection: CollectionDTO;
  picture: HomePicture;
}

function withPicture(collection: CollectionDTO): CollectionWithPicture | null {
  const picture = taxonomyPicture("collection", collection.slug);
  return picture ? { collection, picture } : null;
}

/**
 * 02 — Collections. Each cover sits on its own ground: the surface one in a surface panel, the
 * stone one straight on the page, and the ink one (normally Analog Evening) as the page's single
 * ink band, with the products in its picture listed like the legend of a drawing.
 */
export async function FeaturedCollections() {
  const collections = await loadSection("collections", getFeaturedCollections, []);
  const covers = collections.map(withPicture).filter((entry) => entry !== null);
  if (covers.length === 0) return null;

  const band = covers.find((entry) => entry.picture.scene.ground === "ink") ?? null;
  const features = covers.filter((entry) => entry !== band);
  const bandProducts = band
    ? await loadSection("collections", () => getProductCardsBySlugs(band.picture.scene.products.map((p) => p.slug)), [])
    : [];

  return (
    <section aria-labelledby={HEADING_ID}>
      <Section as="div" spacing="none" className="pt-section pb-section-sm">
        <Container>
          <SectionIntro
            index={2}
            label="Collections"
            headingId={HEADING_ID}
            title="Equipment chosen to work together."
            intro="Small sets for one way of listening, put together and tried as a whole in the studio."
          />
          <div className="mt-16 flex flex-col gap-24 md:mt-24 md:gap-32 lg:gap-40">
            {features.map((entry, index) => (
              <CollectionFeature key={entry.collection.slug} entry={entry} position={index + 1} />
            ))}
          </div>
        </Container>
      </Section>
      {band ? <CollectionInkBand entry={band} position={features.length + 1} products={bandProducts} /> : null}
    </section>
  );
}
