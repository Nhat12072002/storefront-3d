import type { Metadata } from "next";

import { HomeHero } from "@/components/home/hero/home-hero";
import { CategoryIndex } from "@/components/home/range/category-index";
import { PageTransition } from "@/components/motion/page-transition";
import { MAIN_CONTENT_ID } from "@/components/ui/skip-link";
import { editorialImage } from "@/config/editorial-images";
import { routes } from "@/config/routes";
import { STORE } from "@/config/store";

const TITLE = `${STORE.name} - ${STORE.tagline}`;
const SOCIAL_IMAGE = editorialImage("og-base");

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: STORE.description,
  alternates: { canonical: routes.home() },
  openGraph: {
    title: TITLE,
    description: STORE.description,
    url: routes.home(),
    images: [{ url: SOCIAL_IMAGE.src, width: SOCIAL_IMAGE.width, height: SOCIAL_IMAGE.height, alt: SOCIAL_IMAGE.alt }],
  },
};

/** The home page: one sheet that reads from the flagship to the range, the studio and its makers. */
export default function HomePage() {
  return (
    <PageTransition>
      <main id={MAIN_CONTENT_ID} className="flex-1">
        <HomeHero />
        <CategoryIndex />
      </main>
    </PageTransition>
  );
}
