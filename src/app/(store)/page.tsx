import type { Metadata } from "next";

import { contentMetadata } from "@/components/content/content-metadata";
import { AnatomySection } from "@/components/home/anatomy/anatomy-section";
import { CollectionLineups } from "@/components/home/collections/collection-lineups";
import { HomeHero } from "@/components/home/hero/home-hero";
import { BestSellersSection, FeaturedProductsSection } from "@/components/home/rails/home-rails";
import { CategoryIndex } from "@/components/home/range/category-index";
import { OneTurnSection } from "@/components/home/turn/one-turn-section";
import { PageTransition } from "@/components/motion/page-transition";
import { routes } from "@/config/routes";
import { STORE } from "@/config/store";

const TITLE = `${STORE.name} - ${STORE.tagline}`;

/** The store's card as its picture (contentMetadata's default), and the title without the template. */
export const metadata: Metadata = {
  ...contentMetadata({ title: TITLE, description: STORE.description, path: routes.home() }),
  title: { absolute: TITLE },
};

/**
 * The home page: one sheet that reads from the flagship to the range, the best sellers, one
 * product turned all the way round, the collections, one product taken apart and the studio's
 * current picks. Sections are numbered in reading order. The two 3D deep dives (03 and 05) are
 * kept apart by a flat section, so the page alternates between looking and reading.
 */
export default function HomePage() {
  return (
    <PageTransition>
      <HomeHero />
      <CategoryIndex />
      <BestSellersSection index={2} />
      <OneTurnSection index={3} />
      <CollectionLineups index={4} />
      <AnatomySection index={5} />
      <FeaturedProductsSection index={6} />
    </PageTransition>
  );
}
